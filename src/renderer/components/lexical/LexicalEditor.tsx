/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * @module components/lexical/LexicalEditor
 * React component for the Lexical rich text editor in Desktop app.
 * Provides the full-featured text editor. A document of a space is edited
 * with others: the page hands the room it joined (`hooks/useDocumentRoom`),
 * and the room's binding, the people in it and the *View only* label are
 * the ones of `@datalayer/docs` (`collaboration/EditorCollaboration`),
 * loaded when a document first has a room.
 */

import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { EditorState } from 'lexical';
import { LexicalExtensionComposer } from '@lexical/react/LexicalExtensionComposer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import type { KernelSource } from '../../../shared/kernelSources';
import {
  collaborationKey,
  DocumentSkeleton,
  EditorCollaborationContext,
  LexicalConfigProvider,
  LexicalProvider,
  NO_COLLABORATION,
  ThemeContext,
  type EditorCollaborationState,
} from '@datalayer/docs';
import type { EditorCollaborationReport } from '@datalayer/docs/lib/collaboration/EditorCollaboration';
import { Flash } from '@primer/react';
import { useJupyter } from '@datalayer/jupyter-react';
import {
  CodeActionMenuPlugin,
  CommentPlugin,
  ComponentPickerMenuPlugin,
  DraggableBlockPlugin,
  FloatingTextFormatToolbarPlugin,
  JupyterInputOutputPlugin,
  TableActionMenuPlugin,
  TableCellResizerPlugin,
  TableHoverActionsV2Plugin,
} from '@datalayer/docs';
import { ToolbarContext, CommentsProvider } from '@datalayer/docs';
import type { DocumentRoom } from '../../hooks/useDocumentRoom';
import { createDesktopEditorExtension } from './editorExtension';
import { LexicalToolbar } from './LexicalToolbar';
import { RuntimeToolbar } from '../runtime/RuntimeToolbar';
import {
  DatalayerThemeProvider,
  getThemeConfig,
  useSystemColorMode,
} from '@datalayer/primer-addons';
import { useThemeStore } from '../../theme/themeStore';
import '@datalayer/docs/style/lexical/Editor.css';
import '@datalayer/docs/style/lexical/Theme.css';
import './LexicalEditor.css';

/*
 * The room's Lexical binding and the people in it: the module the editor of
 * `@datalayer/docs` loads itself. It is the only one that loads the CRDT.
 */
const EditorCollaboration = lazy(
  () => import('@datalayer/docs/lib/collaboration/EditorCollaboration')
);

/** A room that has not sent its document yet. */
const WAITING_FOR_THE_ROOM: EditorCollaborationState = {
  ...NO_COLLABORATION,
  active: true,
};

const PLACEHOLDER_TEXT = 'Start typing...';

/**
 * Placeholder for empty editor
 */
function Placeholder() {
  return <div className="editor-placeholder">{PLACEHOLDER_TEXT}</div>;
}

/**
 * Properties for the LexicalEditor component
 */
export interface LexicalEditorProps {
  initialContent?: string;
  onSave?: (content: string) => void;
  onContentChange?: (content: string) => void;
  className?: string;
  editable?: boolean;
  /**
   * The document as a room, edited with others: its id, the room once its
   * door answered, or what the door said when it refused. Absent, the
   * document is edited alone.
   *
   * With a room the document is what the room holds, undo is the room's,
   * and a room opened to view only is read, not typed in: the header says
   * *View only* beside the people who are there.
   */
  collaboration?: DocumentRoom;
  /** Where the code cells run; null for nowhere yet. */
  source?: KernelSource | null;
  onSourceSelected?: (source: KernelSource | null) => void;
  serviceManager?: import('@jupyterlab/services').ServiceManager.IManager;
}

/**
 * Inner editor container component with all plugins
 */
function LexicalEditorContainer({
  collaboration,
  onContentChange,
  serviceManager: propsServiceManager,
}: {
  collaboration?: DocumentRoom;
  onContentChange?: (content: string) => void;
  serviceManager?: import('@jupyterlab/services').ServiceManager.IManager;
}) {
  const [floatingAnchorElem, setFloatingAnchorElem] =
    useState<HTMLDivElement | null>(null);
  const [_isLinkEditMode, setIsLinkEditMode] = useState(false);
  // A shared document is not here until its room has sent it: until then
  // a skeleton is drawn, not an empty page to type in. What the room
  // reports is kept with the room it is about.
  const collaborative = collaboration !== undefined;
  const room = collaboration?.room;
  const [reported, setReported] = useState<EditorCollaborationReport>();
  const [header, setHeader] = useState<HTMLDivElement | null>(null);
  const state: EditorCollaborationState = !collaborative
    ? NO_COLLABORATION
    : room && reported && reported.key === collaborationKey(room)
      ? reported
      : WAITING_FOR_THE_ROOM;
  const ready = !collaborative || state.initialized;
  // What the door said when it refused, or why the room stopped for good.
  const refusal = collaboration?.error ?? state.error;

  // The default kernel of the Jupyter context: where the code cells run.
  const { defaultKernel } = useJupyter({
    serviceManager: propsServiceManager,
    startDefaultKernel: !!propsServiceManager,
  });

  const onRef = (_floatingAnchorElem: HTMLDivElement) => {
    if (_floatingAnchorElem !== null) {
      setFloatingAnchorElem(_floatingAnchorElem);
    }
  };

  const onChange = useCallback(
    (editorState: EditorState) => {
      try {
        const jsonString = JSON.stringify(editorState);
        if (onContentChange) {
          onContentChange(jsonString);
        }
      } catch (error) {
        console.debug('Editor state serialization skipped:', error);
      }
    },
    [onContentChange]
  );

  return (
    <EditorCollaborationContext.Provider value={state}>
      <div className="editor-container">
        {collaborative && (
          // Where the people in the room and its access are drawn.
          <div
            className="editor-collaboration"
            ref={setHeader}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              minHeight: 28,
              padding: '4px 8px',
            }}
          />
        )}
        <div className="editor-inner">
          {room && (
            <Suspense fallback={null}>
              <EditorCollaboration
                collaboration={room}
                header={header}
                onState={setReported}
              />
            </Suspense>
          )}

          <OnChangePlugin onChange={onChange} />
          {ready && !refusal && (
            <div className="editor-scroller">
              <div className="editor" ref={onRef}>
                <ContentEditable
                  placeholder={<Placeholder />}
                  aria-placeholder={PLACEHOLDER_TEXT}
                />
              </div>
            </div>
          )}
          {refusal ? (
            <Flash variant="danger">{refusal}</Flash>
          ) : (
            !ready && <DocumentSkeleton maxWidth="100%" />
          )}

          {/* Render plugins after collaboration is ready (or immediately if no collaboration) */}
          {ready && !refusal && (
            <>
              <ComponentPickerMenuPlugin
                initCode="print('🖥️ Desktop')"
                kernel={defaultKernel}
              />
              <TableCellResizerPlugin />
              <TableActionMenuPlugin />
              <TableHoverActionsV2Plugin />
              <JupyterInputOutputPlugin kernel={defaultKernel} />
              <CommentPlugin />
              {floatingAnchorElem && (
                <>
                  <DraggableBlockPlugin anchorElem={floatingAnchorElem} />
                  <CodeActionMenuPlugin anchorElem={floatingAnchorElem} />
                  <FloatingTextFormatToolbarPlugin
                    anchorElem={floatingAnchorElem}
                    setIsLinkEditMode={setIsLinkEditMode}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>
    </EditorCollaborationContext.Provider>
  );
}

/**
 * Main Lexical editor component.
 * Wraps the editor in ToolbarContext and the composer of its extension.
 */
export function LexicalEditor({
  className = '',
  collaboration,
  onContentChange,
  source = null,
  onSourceSelected,
  serviceManager,
}: LexicalEditorProps) {
  const runtimeName = source?.type === 'cloud' ? source.runtimeName : undefined;
  const colorMode = useThemeStore(state => state.colorMode);
  const themeVariant = useThemeStore(state => state.theme);
  const systemColorMode = useSystemColorMode();
  const resolvedMode = colorMode === 'auto' ? systemColorMode : colorMode;
  const themeConfig = getThemeConfig(themeVariant);
  const modeStyles =
    resolvedMode === 'dark'
      ? themeConfig.themeStyles.dark
      : themeConfig.themeStyles.light;
  const themeBackground =
    (modeStyles as Record<string, string>).backgroundColor ??
    'var(--bgColor-default)';
  const lexicalTheme = resolvedMode === 'dark' ? 'dark' : 'light';
  const lexicalId = collaboration?.id || runtimeName || 'desktop-lexical';
  const collaborative = collaboration !== undefined;
  const extension = useMemo(
    () => createDesktopEditorExtension(collaborative),
    [collaborative]
  );

  return (
    <DatalayerThemeProvider
      colorMode={colorMode}
      theme={themeConfig.primerTheme}
      themeStyles={themeConfig.themeStyles}
    >
      <div
        className={`lexical-editor-container ${className}`}
        style={{ backgroundColor: themeBackground }}
      >
        <ThemeContext.Provider value={{ theme: lexicalTheme }}>
          <LexicalConfigProvider lexicalId={lexicalId}>
            <LexicalProvider>
              <LexicalExtensionComposer
                extension={extension}
                contentEditable={null}
              >
                <CommentsProvider>
                  <ToolbarContext>
                    <div className="editor-shell">
                      <RuntimeToolbar
                        source={source}
                        onSourceSelected={onSourceSelected}
                        leftContent={<LexicalToolbar />}
                      />
                      <LexicalEditorContainer
                        collaboration={collaboration}
                        onContentChange={onContentChange}
                        serviceManager={serviceManager}
                      />
                    </div>
                  </ToolbarContext>
                </CommentsProvider>
              </LexicalExtensionComposer>
            </LexicalProvider>
          </LexicalConfigProvider>
        </ThemeContext.Provider>
      </div>
    </DatalayerThemeProvider>
  );
}

export default LexicalEditor;
