/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * @module components/lexical/LexicalEditor
 * React component for the Lexical rich text editor in Desktop app.
 * Provides full-featured text editor with Loro CRDT collaboration support.
 */

import { useCallback, useEffect, useState } from 'react';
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
  commentTheme,
  LexicalConfigProvider,
  LexicalProvider,
  ThemeContext,
} from '@datalayer/docs';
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
import { LoroCollaborationPlugin } from '@datalayer/lexical-loro';
import { ToolbarContext, CommentsProvider } from '@datalayer/docs';
import {
  createDesktopLoroProvider,
  setCollaborationToken,
  setCollaborationUser,
} from '../../services/loro/providerFactory';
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

// Debug: Log that we imported the factory
console.log(
  '[LexicalEditor] Imported createDesktopLoroProvider:',
  createDesktopLoroProvider
);

/**
 * Placeholder for empty editor
 */
function Placeholder() {
  return <div className="editor-placeholder">Start typing...</div>;
}

/**
 * Collaboration configuration for Lexical documents
 */
interface CollaborationConfig {
  enabled: boolean;
  websocketUrl?: string;
  documentId?: string;
  sessionId?: string;
  username?: string;
  userColor?: string;
  token?: string;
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
  collaboration?: CollaborationConfig;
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
  collaboration?: CollaborationConfig;
  onContentChange?: (content: string) => void;
  serviceManager?: import('@jupyterlab/services').ServiceManager.IManager;
}) {
  const [floatingAnchorElem, setFloatingAnchorElem] =
    useState<HTMLDivElement | null>(null);
  const [_isLinkEditMode, setIsLinkEditMode] = useState(false);
  const [isCollabInitialized, setIsCollabInitialized] = useState(
    !collaboration?.enabled
  );

  // Get service manager and default kernel from Jupyter context
  const { serviceManager, defaultKernel } = useJupyter({
    serviceManager: propsServiceManager,
    startDefaultKernel: !!propsServiceManager,
  });

  // Log service manager and kernel availability
  useEffect(() => {
    console.log('[LexicalEditor] Service Manager:', serviceManager);
    console.log('[LexicalEditor] Default Kernel:', defaultKernel);
  }, [serviceManager, defaultKernel]);

  // Set collaboration state IMMEDIATELY and SYNCHRONOUSLY before any rendering
  if (collaboration?.enabled) {
    if (collaboration?.token) {
      setCollaborationToken(collaboration.token);
    }
    if (collaboration?.username && collaboration?.userColor) {
      setCollaborationUser(collaboration.username, collaboration.userColor);
    }
  }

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

  useEffect(() => {
    // Reset collaboration state when document changes
    setIsCollabInitialized(!collaboration?.enabled);
  }, [collaboration?.documentId, collaboration?.enabled]);

  const onCollabInitialization = useCallback((initialized: boolean) => {
    console.log('[LexicalEditor] Collaboration initialized:', initialized);
    setIsCollabInitialized(initialized);
  }, []);

  // TEST: Call the factory directly to verify it works
  useEffect(() => {
    if (collaboration?.enabled && collaboration.documentId) {
      console.log('[LexicalEditor] 🔍 TESTING provider factory directly:');
      console.log(
        '[LexicalEditor] Factory function:',
        createDesktopLoroProvider
      );
      console.log(
        '[LexicalEditor] Factory type:',
        typeof createDesktopLoroProvider
      );
      console.log(
        '[LexicalEditor] Factory name:',
        createDesktopLoroProvider.name
      );
    }
  }, [collaboration?.enabled, collaboration?.documentId]);

  return (
    <div className="editor-container">
      <div className="editor-inner">
        {collaboration?.enabled && collaboration.documentId ? (
          <>
            {console.log(
              '[LexicalEditor] ⚡ Rendering LoroCollaborationPlugin with:',
              {
                id: collaboration.documentId,
                providerFactory: createDesktopLoroProvider,
                providerFactoryType: typeof createDesktopLoroProvider,
                providerFactoryName: createDesktopLoroProvider?.name,
                websocketUrl: collaboration.websocketUrl,
                username: collaboration.username,
                cursorColor: collaboration.userColor,
              }
            )}
            <LoroCollaborationPlugin
              id={collaboration.documentId}
              shouldBootstrap
              showCollaborators
              providerFactory={createDesktopLoroProvider}
              websocketUrl={collaboration.websocketUrl || ''}
              username={collaboration.username}
              cursorColor={collaboration.userColor}
              onInitialization={onCollabInitialization}
            />
          </>
        ) : null}

        {/* Always render editor, even before collaboration initializes */}
        <HistoryPlugin />
        <OnChangePlugin onChange={onChange} />
        <RichTextPlugin
          contentEditable={
            <div className="editor-scroller">
              <div className="editor" ref={onRef}>
                <ContentEditable />
              </div>
            </div>
          }
          placeholder={<Placeholder />}
          ErrorBoundary={LexicalErrorBoundary}
        />

        {/* Render plugins after collaboration is ready (or immediately if no collaboration) */}
        {isCollabInitialized && (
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
            <CommentPlugin providerFactory={undefined} />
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
  );
}

/**
 * Main Lexical editor component with Loro CRDT collaboration.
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
  const lexicalId =
    collaboration?.documentId || runtimeName || 'desktop-lexical';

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
