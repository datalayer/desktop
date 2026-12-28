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

import { Suspense, lazy, useCallback, useState } from 'react';
import { EditorState } from 'lexical';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { TableCellNode, TableNode, TableRowNode } from '@lexical/table';
import { ListItemNode, ListNode } from '@lexical/list';
import { AutoLinkNode, LinkNode } from '@lexical/link';
import { CodeNode } from '@lexical/code';
import { MarkNode } from '@lexical/mark';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { AutoFocusPlugin } from '@lexical/react/LexicalAutoFocusPlugin';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { HashtagNode } from '@lexical/hashtag';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { CheckListPlugin } from '@lexical/react/LexicalCheckListPlugin';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import type { KernelSource } from '../../../shared/kernelSources';
import { HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import {
  collaborationKey,
  commentTheme,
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
import {
  JupyterInputHighlightNode,
  JupyterInputNode,
  JupyterOutputNode,
} from '@datalayer/docs';
import { useJupyter } from '@datalayer/jupyter-react';
import {
  AutoEmbedPlugin,
  AutoLinkPlugin,
  CollapsibleContainerNode,
  CollapsibleContentNode,
  CollapsiblePlugin,
  CollapsibleTitleNode,
  CodeActionMenuPlugin,
  CommentPlugin,
  ComponentPickerMenuPlugin,
  DraggableBlockPlugin,
  EquationNode,
  EquationsPlugin,
  ExcalidrawNode,
  ExcalidrawPlugin,
  FloatingTextFormatToolbarPlugin,
  HorizontalRulePlugin,
  ImageNode,
  ImagesPlugin,
  JupyterInputOutputPlugin,
  ListMaxIndentLevelPlugin,
  MarkdownPlugin,
  TableActionMenuPlugin,
  TableCellResizerPlugin,
  TableHoverActionsV2Plugin,
  TablePlugin,
  YouTubeNode,
  YouTubePlugin,
} from '@datalayer/docs';
import { ToolbarContext, CommentsProvider } from '@datalayer/docs';
import type { DocumentRoom } from '../../hooks/useDocumentRoom';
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

/**
 * Placeholder for empty editor
 */
function Placeholder() {
  return <div className="editor-placeholder">Start typing...</div>;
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
 * Initial editor configuration
 */
const initialConfig = {
  editorState: null,
  namespace: 'Datalayer Desktop',
  theme: commentTheme,
  onError(error: Error) {
    console.error('Lexical editor error:', error);
  },
  nodes: [
    AutoLinkNode,
    CodeNode,
    CollapsibleContainerNode,
    CollapsibleContentNode,
    CollapsibleTitleNode,
    EquationNode,
    ExcalidrawNode,
    HashtagNode,
    HeadingNode,
    HorizontalRuleNode,
    ImageNode,
    JupyterInputHighlightNode,
    JupyterInputNode,
    JupyterOutputNode,
    LinkNode,
    ListItemNode,
    ListNode,
    MarkNode,
    QuoteNode,
    TableCellNode,
    TableNode,
    TableRowNode,
    YouTubeNode,
  ],
};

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

          {/* Undo is the room's in a shared document: it undoes the person's own changes only */}
          {!collaborative && <HistoryPlugin />}
          <OnChangePlugin onChange={onChange} />
          <RichTextPlugin
            contentEditable={
              <div
                className="editor-scroller"
                style={ready && !refusal ? undefined : { display: 'none' }}
              >
                <div className="editor" ref={onRef}>
                  <ContentEditable />
                </div>
              </div>
            }
            placeholder={ready && !refusal ? <Placeholder /> : null}
            ErrorBoundary={LexicalErrorBoundary}
          />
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
              <EquationsPlugin />
              <CollapsiblePlugin />
              <AutoFocusPlugin />
              <TablePlugin />
              <TableCellResizerPlugin />
              <TableActionMenuPlugin />
              <TableHoverActionsV2Plugin />
              <ListPlugin />
              <CheckListPlugin />
              <LinkPlugin />
              <AutoLinkPlugin />
              <ListMaxIndentLevelPlugin maxDepth={7} />
              <MarkdownPlugin />
              <JupyterInputOutputPlugin kernel={defaultKernel} />
              <ImagesPlugin />
              <ExcalidrawPlugin />
              <HorizontalRulePlugin />
              <YouTubePlugin />
              <AutoEmbedPlugin />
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
 * Wraps the editor in ToolbarContext and LexicalComposer.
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
              <LexicalComposer initialConfig={initialConfig}>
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
              </LexicalComposer>
            </LexicalProvider>
          </LexicalConfigProvider>
        </ThemeContext.Provider>
      </div>
    </DatalayerThemeProvider>
  );
}

export default LexicalEditor;
