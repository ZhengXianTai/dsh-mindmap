/**
 * dsh-mindmap — browser half.
 *
 * A `main` panel plus a sidebar entry. The panel renders every branch of the
 * session tree as a mind map, auto-summarizes each branch through the host
 * half, and offers the two actions that make a tree pleasant to learn with:
 *
 *   - create a subtopic (fork at the current completed turn, then open it)
 *   - return to the parent (optionally carrying the subtopic summary back as
 *     a draft, so the parent learns the conclusion without the transcript)
 *
 * The browser bundle is authored directly in the module-loader format used by
 * the other DSH client plugins, so the package needs no build step.
 */
/* The factory id MUST equal the installed package name: the module system keys
 * the boot graph by package name (`client-modules: no registered factory for
 * "<package>"` otherwise), so a locally mounted `dsh-mindmap` and the published
 * `@zhengxiantai/dsh-mindmap` must not diverge. */
window.__ModuleLoader__.load({
  id: '@zhengxiantai/dsh-mindmap',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef, useCallback, useSyncExternalStore } = React

    const NS = 'mindmap'
    const PANEL_ID = 'mindmap'
    const API = '/mindmap/api'
    /* Fixed hierarchy palette: current node, parent, grandparent, ... */
    const TURN_LEVEL_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#64748b']

    const NODE_W = 252
    const NODE_H = 112
    const GAP_X = 96
    const GAP_Y = 18
    const PAD = 56
    const DEFAULT_SCALE = 1
    const MIN_SCALE = 0.25
    const MAX_SCALE = 2.2
    const ZOOM_IN_FACTOR = 1.18
    const ZOOM_OUT_FACTOR = 0.85
    const VIEW_TRANSITION_MS = 300
    const EXPORT_SCALE = 2
    const EXPORT_MAX_SIDE = 16384
    const EXPORT_MAX_AREA = 64_000_000
    const EXPORT_FONT_FALLBACK = 'system-ui, -apple-system, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", sans-serif'

    /* ── stylesheet ─────────────────────────────────────────────────────── */

    const CSS = `
.mm-root{--mm-accent:var(--dsw-alias-state-business-primary,#4d6bfe);--mm-card:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.06));--mm-border:var(--dsw-alias-border-l2,rgba(127,127,127,.24));--mm-border-strong:var(--dsw-alias-border-l3,rgba(127,127,127,.36));--mm-text:var(--dsw-alias-label-primary,#e8e8ec);--mm-sub:var(--dsw-alias-label-secondary,#b4b4bd);--mm-mute:var(--dsw-alias-label-tertiary,#8b8b95);--mm-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));box-sizing:border-box;height:100%;min-height:0;color:var(--mm-text);font-size:13px;line-height:20px;display:flex;flex-direction:column;background:transparent;position:relative}
.mm-head{box-sizing:border-box;flex:none;align-items:center;gap:12px;min-height:56px;padding:10px 18px;border-bottom:.5px solid var(--mm-border);display:flex;flex-wrap:wrap}
.mm-headMain{flex-direction:column;gap:1px;min-width:0;display:flex}
.mm-headTitle{white-space:nowrap;font-size:15px;font-weight:600;line-height:22px}
.mm-headSub{white-space:nowrap;color:var(--mm-mute);font-size:12px;line-height:18px}
.mm-headActions{margin-left:auto;align-items:center;gap:6px;display:flex}
.mm-btn{box-sizing:border-box;height:28px;color:var(--mm-sub);cursor:pointer;white-space:nowrap;background:0 0;border:.5px solid var(--mm-border);border-radius:8px;align-items:center;gap:5px;padding:0 9px;font:inherit;font-size:12px;display:inline-flex}
.mm-btn:hover:not(:disabled){background:var(--mm-hover);color:var(--mm-text)}
.mm-btn:disabled{opacity:.45;cursor:default}
.mm-btn.primary{background:var(--mm-accent);border-color:transparent;color:#fff}
.mm-btn.primary:hover:not(:disabled){background:var(--mm-accent);color:#fff;filter:brightness(1.08)}
.mm-btn.icon{width:28px;justify-content:center;padding:0}
.mm-select{box-sizing:border-box;height:28px;max-width:240px;color:var(--mm-sub);background:var(--dsw-alias-bg-layer-1,rgba(127,127,127,.06));border:.5px solid var(--mm-border);border-radius:8px;outline:none;padding:0 8px;font:inherit;font-size:12px}
.mm-select:hover{color:var(--mm-text)}
.mm-select:focus{border-color:var(--mm-accent)}
.mm-body{min-height:0;flex:1;display:flex;position:relative}
.mm-canvas{min-width:0;flex:1;position:relative;overflow:hidden;cursor:grab;user-select:none;-webkit-user-select:none;background-image:radial-gradient(circle,var(--mm-border) 1px,transparent 1.2px);background-size:24px 24px}
.mm-canvas[data-dragging=true]{cursor:grabbing}
.mm-canvas:focus{outline:none}
.mm-world{position:absolute;top:0;left:0;transform-origin:0 0;will-change:transform}
.mm-edges{position:absolute;top:0;left:0;overflow:visible;pointer-events:none}
.mm-edge{fill:none;stroke:var(--mm-mute);stroke-width:1.25;opacity:.7}
.mm-edge[data-active=true]{stroke:var(--mm-accent);stroke-width:1.75;opacity:1}
.mm-node{box-sizing:border-box;position:absolute;width:252px;height:112px;padding:11px 13px 10px;border-radius:12px;border:.5px solid var(--mm-border-strong);background:var(--mm-card);text-align:left;cursor:pointer;user-select:none;-webkit-user-select:none;display:flex;flex-direction:column;gap:5px;overflow:hidden;transition:border-color .12s,box-shadow .12s,background .12s}
.mm-node:hover{background:color-mix(in srgb,var(--mm-card) 82%,var(--mm-hover))}
.mm-node[data-selected=true]{border-color:var(--mm-accent);box-shadow:0 0 0 1px var(--mm-accent),0 6px 22px rgba(0,0,0,.18)}
.mm-node[data-current=true]:before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:3px;border-radius:0 3px 3px 0;background:var(--mm-accent)}
.mm-nodeTop{align-items:center;gap:6px;min-width:0;display:flex}
.mm-nodeTitle{min-width:0;flex:1;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600;line-height:19px;overflow:hidden}
.mm-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--mm-mute)}
.mm-dot[data-running=true]{background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.18);animation:mm-pulse 1.6s ease-in-out infinite}
.mm-nodeSummary{color:var(--mm-sub);-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:12px;line-height:17px;display:-webkit-box;overflow:hidden;flex:1}
.mm-nodeMeta{margin-top:auto;color:var(--mm-mute);align-items:center;gap:6px;font-size:11px;line-height:16px;display:flex}
.mm-nodeMeta .mm-spacer{flex:1}
.mm-badge{color:var(--mm-mute);border:.5px solid var(--mm-border);border-radius:5px;padding:0 4px;font-size:10px;line-height:15px}
.mm-badge[data-kind=current]{color:var(--mm-accent);border-color:color-mix(in srgb,var(--mm-accent) 45%,transparent)}
.mm-badge[data-kind=parent]{color:var(--mm-accent);border-color:color-mix(in srgb,var(--mm-accent) 45%,transparent)}
.mm-badge[data-kind=ai]{color:var(--mm-sub);border-color:var(--mm-border-strong);flex:none;letter-spacing:.02em}
.mm-badge[data-kind=degraded]{color:#d97706;border-color:rgba(217,119,6,.4)}
.mm-nodeTools{opacity:0;position:absolute;top:6px;right:6px;align-items:center;gap:2px;display:flex;transition:opacity .12s}
.mm-node:hover .mm-nodeTools,.mm-node:focus-within .mm-nodeTools,.mm-node[data-selected=true] .mm-nodeTools{opacity:1}
.mm-nodeTool{width:22px;height:22px;color:var(--mm-sub);cursor:pointer;background:var(--mm-card);border:.5px solid var(--mm-border);border-radius:6px;justify-content:center;align-items:center;padding:0;font:inherit;font-size:13px;line-height:1;display:inline-flex}
.mm-nodeTool:hover{color:var(--mm-text);background:var(--mm-hover)}
.mm-nodeTool[data-danger=true]{margin-left:3px}
.mm-nodeTool[data-danger=true]:hover{color:#ef4444;background:rgba(239,68,68,.12);border-color:rgba(239,68,68,.45)}
.mm-drawer{box-sizing:border-box;width:336px;flex:none;border-left:.5px solid var(--mm-border);background:var(--dsw-alias-bg-layer-2,var(--mm-card));flex-direction:column;min-height:0;display:flex;overflow:auto}
.mm-drawerHead{position:sticky;top:0;z-index:2;background:inherit;border-bottom:.5px solid var(--mm-border);align-items:flex-start;gap:8px;padding:14px 14px 12px;display:flex}
.mm-drawerTitle{margin:0;flex:1;overflow-wrap:anywhere;font-size:14px;font-weight:600;line-height:20px}
.mm-drawerHead .mm-badge{flex:none;margin-top:2px}
.mm-drawerBody{flex-direction:column;gap:14px;padding:14px;display:flex}
.mm-kicker{color:var(--mm-mute);letter-spacing:.04em;text-transform:uppercase;font-size:10.5px;font-weight:600;line-height:16px}
.mm-summary{color:var(--mm-sub);white-space:pre-wrap;margin:0;font-size:12.5px;line-height:19px}
.mm-emptyLine{color:var(--mm-mute);margin:0;font-size:12px;font-style:italic;line-height:18px}
.mm-openList{margin:0;padding-left:18px;color:var(--mm-sub);font-size:12px;line-height:18px}
.mm-openList li{margin:2px 0}
.mm-actions{flex-wrap:wrap;gap:6px;display:flex}
.mm-facts{margin:0;flex-direction:column;gap:0;display:flex}
.mm-fact{border-bottom:.5px solid var(--mm-border);justify-content:space-between;align-items:baseline;gap:12px;padding:6px 0;display:flex}
.mm-fact:last-child{border-bottom:0}
.mm-fact dt{color:var(--mm-mute);flex:none;font-size:11.5px}
.mm-fact dd{text-align:right;overflow-wrap:anywhere;margin:0;font-size:11.5px}
.mm-code{font-family:var(--dsw-font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:11px}
.mm-empty{text-align:center;flex:1;justify-content:center;align-items:center;gap:8px;padding:32px;display:flex;flex-direction:column}
.mm-emptyTitle{margin:0;font-size:15px;font-weight:600}
.mm-emptyText{max-width:380px;color:var(--mm-mute);margin:0;font-size:12.5px;line-height:19px}
.mm-error{border:.5px solid rgba(239,68,68,.35);border-radius:8px;background:rgba(239,68,68,.08);color:var(--dsw-alias-state-error-primary,#ef4444);margin:10px 18px 0;padding:8px 10px;font-size:12px;line-height:18px}
.mm-overlay{z-index:1000;background:rgba(0,0,0,.42);justify-content:center;align-items:center;padding:24px;display:flex;position:fixed;inset:0}
.mm-modal{box-sizing:border-box;width:min(480px,100%);max-height:min(86vh,720px);overflow:auto;background:var(--dsw-alias-bg-layer-1,#1c1c20);border:.5px solid var(--mm-border-strong);border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.42);flex-direction:column;gap:12px;padding:18px;display:flex}
.mm-modalTitle{margin:0;font-size:15px;font-weight:600;line-height:22px}
.mm-modalText{color:var(--mm-mute);margin:0;font-size:12px;line-height:18px}
.mm-input{box-sizing:border-box;width:100%;min-height:96px;resize:vertical;color:var(--mm-text);background:var(--dsw-alias-bg-layer-3,rgba(127,127,127,.08));border:.5px solid var(--mm-border-strong);border-radius:10px;outline:none;padding:10px 12px;font:inherit;font-size:13px;line-height:20px}
.mm-input:focus{border-color:var(--mm-accent);box-shadow:inset 0 0 0 .5px var(--mm-accent)}
.mm-renameInput{min-height:40px;height:40px;resize:none;font-size:13px}
.mm-modes{flex-direction:column;gap:6px;display:flex}
.mm-mode{box-sizing:border-box;cursor:pointer;border:.5px solid var(--mm-border);border-radius:10px;align-items:flex-start;gap:9px;padding:9px 11px;display:flex}
.mm-mode[data-active=true]{border-color:var(--mm-accent);background:color-mix(in srgb,var(--mm-accent) 8%,transparent)}
.mm-mode input{margin:3px 0 0;accent-color:var(--mm-accent)}
.mm-modeMain{flex-direction:column;gap:1px;min-width:0;display:flex}
.mm-modeTitle{font-size:12.5px;font-weight:600;line-height:18px}
.mm-modeHint{color:var(--mm-mute);font-size:11.5px;line-height:17px}
.mm-modalFoot{justify-content:flex-end;align-items:center;gap:8px;display:flex}
.mm-modal.wide{width:min(680px,100%)}
.mm-modal.mm-bridge{width:min(560px,100%)}
.mm-bridgeList{flex-direction:column;gap:3px;max-height:min(54vh,430px);display:flex;overflow:auto;border:.5px solid var(--mm-border);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-3,#26262b) 55%,transparent);padding:5px}
.mm-bridgeOption{box-sizing:border-box;width:100%;color:var(--mm-text);cursor:pointer;text-align:left;background:transparent;border:.5px solid transparent;border-radius:8px;align-items:flex-start;gap:10px;padding:8px 10px;font:inherit;display:flex}
.mm-bridgeOption:hover,.mm-bridgeOption:focus-visible{border-color:var(--mm-border);background:var(--mm-hover);outline:none}
.mm-bridgeOption[data-parent=true]{border-color:color-mix(in srgb,var(--mm-accent) 34%,transparent);background:color-mix(in srgb,var(--mm-accent) 6%,transparent)}
.mm-bridgeOptionMain{min-width:0;flex:1;flex-direction:column;gap:1px;display:flex}
.mm-bridgeOptionTitle{text-overflow:ellipsis;white-space:nowrap;font-size:12.5px;font-weight:600;line-height:18px;overflow:hidden}
.mm-bridgeOptionSub{color:var(--mm-mute);-webkit-line-clamp:1;-webkit-box-orient:vertical;font-size:11.5px;line-height:17px;display:-webkit-box;overflow:hidden}
.mm-bridgeOptionTags{flex:none;align-items:center;gap:4px;padding-top:1px;display:flex}
.mm-bridgeSep{border-top:.5px solid var(--mm-border);margin:3px 2px}
.mm-turnsHead{display:flex;align-items:center;justify-content:space-between;gap:8px}
.mm-turns{flex-direction:column;gap:8px;max-height:56vh;display:flex;overflow:auto;padding-right:2px}
.mm-turn{border:.5px solid var(--mm-border);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#1c1c20) 55%,transparent);padding:9px 11px}
.mm-turnHead{flex-wrap:wrap;align-items:center;gap:8px;display:flex}
.mm-turnIndex{font-size:12px;font-weight:600;line-height:18px}
.mm-turnTime{color:var(--mm-mute);margin-right:auto;font-size:11px;line-height:17px}
.mm-turnText{text-overflow:ellipsis;margin-top:5px;font-size:12px;line-height:18px;overflow:hidden}
.mm-turnSub{color:var(--mm-mute);text-overflow:ellipsis;margin-top:3px;font-size:11.5px;line-height:17px;overflow:hidden}
.mm-toast{z-index:1200;position:fixed;left:50%;bottom:26px;transform:translateX(-50%);background:var(--dsw-alias-bg-layer-3,#26262b);border:.5px solid var(--mm-border-strong);border-radius:9px;box-shadow:0 10px 30px rgba(0,0,0,.28);color:var(--mm-text);max-width:min(560px,90vw);padding:9px 14px;font-size:12.5px;line-height:18px}
.mm-spin{width:12px;height:12px;border:1.5px solid color-mix(in srgb,var(--mm-mute) 40%,transparent);border-top-color:var(--mm-sub);border-radius:50%;display:inline-block;animation:mm-spin .8s linear infinite}
@keyframes mm-spin{to{transform:rotate(360deg)}}
@keyframes mm-pulse{0%,to{opacity:1}50%{opacity:.45}}
.mm-mode[data-active=true]{color:var(--mm-text);border-color:color-mix(in srgb,var(--mm-accent) 55%,var(--mm-border));background:color-mix(in srgb,var(--mm-accent) 9%,transparent)}
.mm-cta{z-index:24;position:absolute;left:50%;bottom:20px;transform:translateX(-50%);box-shadow:0 10px 28px rgba(0,0,0,.24);white-space:nowrap;background:var(--mm-accent);border:0;border-radius:999px;color:#fff;cursor:pointer;align-items:center;gap:8px;padding:8px 16px;font:inherit;font-size:12.5px;font-weight:600;display:inline-flex}
.mm-cta:hover{filter:brightness(1.08)}
.mm-cta kbd{background:#ffffff2b;border-radius:5px;padding:1px 5px;font-family:var(--dsw-font-mono,ui-monospace,monospace);font-size:10.5px;font-weight:500}
.mm-float{z-index:35;box-sizing:border-box;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#1c1c20) 62%,transparent);backdrop-filter:blur(24px) saturate(1.3);-webkit-backdrop-filter:blur(24px) saturate(1.3);border:.5px solid color-mix(in srgb,var(--mm-border-strong) 70%,transparent);border-radius:16px;box-shadow:0 30px 90px rgba(0,0,0,.42),inset 0 1px 0 #ffffff1f;flex-direction:column;min-width:400px;min-height:280px;display:flex;position:absolute;overflow:hidden}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.mm-float{background:var(--dsw-alias-bg-layer-1,#1c1c20)}}
.mm-float[data-minimized=true]{min-height:0;height:auto!important}
.mm-float[data-minimized=true] .mm-floatBody,.mm-float[data-minimized=true] .mm-resize{display:none}
.mm-float[data-maximized=true]{border-radius:0;border-width:0;box-shadow:none}
.mm-float[data-maximized=true] .mm-floatHead{cursor:default}
.mm-float[data-maximized=true] .mm-resize{display:none}
.mm-floatHead{cursor:grab;touch-action:none;-webkit-app-region:no-drag;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1,#1c1c20) 38%,transparent);flex:none;align-items:center;gap:8px;height:40px;padding:0 8px 0 13px;border-bottom:.5px solid var(--mm-border);display:flex;user-select:none}
.mm-floatHead:active{cursor:grabbing}
.mm-floatTitle{text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1;font-size:12.5px;font-weight:600}
.mm-floatTools{flex:none;align-items:center;gap:2px;display:flex}
.mm-floatTool{width:26px;height:26px;color:var(--mm-sub);cursor:pointer;background:0 0;border:0;border-radius:6px;justify-content:center;align-items:center;padding:0;font:inherit;font-size:14px;line-height:1;display:inline-flex}
.mm-floatTool:hover{background:var(--mm-hover);color:var(--mm-text)}
.mm-floatTool[data-active=true]{background:var(--mm-hover);color:var(--mm-text)}
.mm-floatBody{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.mm-floatChat{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.mm-floatChat>[data-slot-factory="conversation.content"]{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column}
.mm-floatChat [data-conversation-content]{flex:1;min-height:0;min-width:0}
.mm-floatFallback{color:var(--mm-sub);flex:1;justify-content:center;align-items:center;gap:10px;padding:24px;display:flex;flex-direction:column;text-align:center}
.mm-floatFallback p{margin:0;font-size:12.5px;line-height:19px}
.mm-resize{z-index:4;background:transparent;position:absolute;touch-action:none}
.mm-resize[data-dir=n]{top:0;left:14px;right:14px;height:8px;cursor:ns-resize}
.mm-resize[data-dir=s]{bottom:0;left:14px;right:14px;height:8px;cursor:ns-resize}
.mm-resize[data-dir=w]{top:14px;bottom:14px;left:0;width:8px;cursor:ew-resize}
.mm-resize[data-dir=e]{top:14px;bottom:14px;right:0;width:8px;cursor:ew-resize}
.mm-resize[data-dir=nw],.mm-resize[data-dir=ne],.mm-resize[data-dir=sw],.mm-resize[data-dir=se]{width:16px;height:16px}
.mm-resize[data-dir=nw]{top:0;left:0;cursor:nwse-resize}
.mm-resize[data-dir=ne]{top:0;right:0;cursor:nesw-resize}
.mm-resize[data-dir=sw]{bottom:0;left:0;cursor:nesw-resize}
.mm-resize[data-dir=se]{bottom:0;right:0;cursor:nwse-resize}
.mm-resize[data-dir=se]:after{content:"";border-right:2px solid var(--mm-border-strong);border-bottom:2px solid var(--mm-border-strong);border-radius:0 0 3px 0;width:7px;height:7px;position:absolute;bottom:4px;right:4px;opacity:.65}
@media (max-width:900px){.mm-drawer{box-sizing:border-box;z-index:20;background:var(--dsw-alias-bg-layer-1,#1c1c20);border-left:.5px solid var(--mm-border-strong);position:absolute;top:0;right:0;bottom:0;box-shadow:-18px 0 50px rgba(0,0,0,.28)}.mm-float{min-width:0;left:8px!important;right:8px;width:auto!important}.mm-float[data-maximized=true]{left:0!important;right:0;width:auto!important}}
@media (prefers-reduced-motion:reduce){.mm-dot,.mm-spin{animation:none}.mm-node,.mm-nodeTools{transition:none}}
`
    const STYLE_ID = 'dsh-mindmap/styles.css'
    if (typeof document !== 'undefined' && document.querySelector(`style[data-plugin-css="${STYLE_ID}"]`) === null) {
      const style = document.createElement('style')
      style.dataset.plugin = 'dsh-mindmap'
      style.dataset.pluginCss = STYLE_ID
      style.textContent = CSS
      document.head.appendChild(style)
    }

    /* ── dictionary ─────────────────────────────────────────────────────── */

    const zh = {
      panel: '话题地图',
      title: '话题地图',
      subtitle: '{n} 个话题 · {running} 个进行中',
      emptyTitle: '还没有可显示的话题',
      emptyText: '先开始一段对话，或在侧边栏新建会话。之后每次「插入子话题」都会在这里长出一根新枝。',
      fit: '适配视图',
      zoomIn: '放大',
      zoomOut: '缩小',
      expandAll: '展开全部',
      collapseAll: '收起全部',
      showSubagents: '显示子代理',
      rightSidebar: '右侧栏',
      refreshAll: '总结全部',
      refreshOne: '重新总结',
      summarizing: '总结中…',
      exportImage: '导出图片',
      exporting: '导出中…',
      exportHint: '将当前话题树导出为高清 PNG（包含折叠的分支）',
      exported: '图片已导出',
      exportFailed: '导出图片失败',
      noSummary: '尚未总结',
      open: '打开对话',
      openFloat: '浮窗对话',
      rename: '重命名',
      renameTitle: '重命名话题',
      renameHint: '会同步修改左侧栏和思维导图中的会话标题。',
      renamePlaceholder: '输入新的会话标题',
      renameRequired: '标题不能为空',
      renamed: '已重命名',
      renameFailed: '重命名失败',
      save: '保存',
      saving: '保存中…',
      newChild: '新子话题',
      childDraft: '子话题草稿',
      briefBranch: '轻量子话题',
      viewChat: '查看对话',
      newChildHint: '在浮窗中输入并在发送后生成子节点',
      floatToggle: '浮窗',
      askChild: '提问新子话题',
      deleteNode: '删除节点',
      deleteTitle: '删除这个节点？',
      deleteText: '节点会从侧边栏和话题地图中移除；会话日志仍保留，可在归档中恢复。若正在运行，会先停止。子话题会保留，并接到最近的可见父节点下。',
      delete: '删除',
      deleting: '删除中…',
      deleted: '已从地图删除，可在归档中恢复',
      deleteFailed: '删除失败',
      turnsTitle: '轮次',
      turnsEmpty: '这个节点还没有可回退的轮次',
      turnN: '第 {n} 轮',
      rewindTitle: '从此轮重开',
      rewindHint: '会创建一个新节点，只继承这一轮之前的历史；这一轮及之后都不会进入新节点。旧节点会归档（可恢复）。',
      rewindAction: '创建回退节点',
      rewindConfirm: '从第 {n} 轮重开并归档旧节点？',
      rewound: '已创建回退节点，旧节点已归档',
      rewindFailed: '回退失败',
      rewindArchiveFailed: '回退节点已创建，但旧节点归档失败',
      hostStale: 'Host 半侧仍是旧版本，缺少 /mindmap/api/turns。请完全退出并重启 DSH 后再试。',
      floatOpen: '在浮窗中打开',
      floatFull: '在主页打开',
      floatClose: '关闭浮窗',
      floatMinimize: '最小化',
      floatRestore: '还原',
      floatMaximize: '最大化',
      floatRestoreSize: '还原大小',
      floatResize: '拖动边缘或角调整大小',
      floatUnavailable: '当前 DSH 版本不支持嵌入式会话，请在主页打开',
      floatFallback: '浮窗加载失败，请在主页打开',
      floatBlank: '这是新会话，在主页打开后开始对话',
      floatShortcut: 'Ctrl+Shift+M',
      floatHint: '选中节点后按 Ctrl+Shift+M 新建子话题浮窗',
      mapHome: '地图主区',
      mapHomeHint: '开启后，左栏选择会话只会载入地图，不再切换主面板',
      fullOpen: '完整会话',
      branch: '新建子话题',
      backToParent: '回到父话题',
      backToRoot: '回到根话题',
      bridge: '带回结论到…',
      bridgeTitle: '选择要带回结论的话题',
      bridgeHint: '点击任意目标话题；只会预填到对方输入框，不会自动发送。',
      bridgeSource: '结论来自「{name}」',
      bridgeEmpty: '当前地图没有其它可接收结论的话题',
      copy: '复制概要',
      copied: '概要已复制',
      current: '当前',
      root: '根话题',
      aiTitle: 'AI 标题',
      aiTitleHint: '由模型根据话题内容总结；点 ✎ 可改成固定标题',
      degraded: '离线概要',
      turns: '{n} 轮',
      steps: '{n} 步',
      turnsLabel: '轮次',
      stepsLabel: '步骤',
      justNow: '刚刚',
      minutesAgo: '{n} 分钟前',
      hoursAgo: '{n} 小时前',
      daysAgo: '{n} 天前',
      branchTitle: '从「{name}」生长一个子话题',
      branchHint: '子话题会从当前话题的最后一个完整轮次分叉；之后回到父话题时，父话题不会带上子话题的对话内容。',
      question: '你想深入的问题',
      questionPlaceholder: '例如：为什么这个协议需要三次握手？',
      modeInherit: '继承当前上下文',
      modeInheritHint: '子话题从父话题的完整讨论继续，适合顺着当前思路深入。',
      modeBrief: '只带摘要',
      modeBriefHint: '子话题只收到一段父话题摘要和你的问题，上下文最小，适合跳出去查一个独立概念。',
      create: '创建并打开',
      cancel: '取消',
      creating: '创建中…',
      created: '子话题已创建，在输入框写下你的问题即可开始',
      branchFailed: '创建子话题失败',
      openFailed: '打开会话失败',
      noTurn: '当前话题还没有完整的一轮对话，先聊一轮再来分支',
      questionRequired: '请先写下要讨论的问题',
      summaryFailed: '总结失败，稍后重试',
      fetchFailed: '话题摘要服务不可用，请刷新页面重试',
      carry: '已把「{name}」的结论放进「{target}」的输入框',
      carryFailed: '没有可带回的结论，先总结这个话题',
      openHint: '双击话题卡片也可以打开对话',
      sessionId: '会话 ID',
      workspace: '工作目录',
      updated: '最近活动',
      parent: '父话题',
      children: '直接子话题',
      openQuestions: '待探索',
      overview: '概要',
      details: '详情',
      close: '关闭',
      selectHint: '选择一个话题查看详情',
      summarizingCount: '{n} 个话题总结中',
      allFresh: '所有话题都已总结',
    }

    const en = {
      panel: 'Topic map',
      title: 'Topic map',
      subtitle: '{n} topics · {running} running',
      emptyTitle: 'No topics yet',
      emptyText: 'Start a conversation, or create a session from the sidebar. Every “New subtopic” grows a new branch here.',
      fit: 'Fit view',
      zoomIn: 'Zoom in',
      zoomOut: 'Zoom out',
      expandAll: 'Expand all',
      collapseAll: 'Collapse all',
      showSubagents: 'Show subagents',
      rightSidebar: 'Right sidebar',
      refreshAll: 'Summarize all',
      refreshOne: 'Summarize again',
      summarizing: 'Summarizing…',
      exportImage: 'Export image',
      exporting: 'Exporting…',
      exportHint: 'Export the current topic tree as a high-resolution PNG (including collapsed branches)',
      exported: 'Image exported',
      exportFailed: 'Image export failed',
      noSummary: 'Not summarized yet',
      open: 'Open conversation',
      openFloat: 'Floating chat',
      rename: 'Rename',
      renameTitle: 'Rename topic',
      renameHint: 'This updates the session title in the left sidebar and on the mind map.',
      renamePlaceholder: 'Enter a new session title',
      renameRequired: 'Title cannot be empty',
      renamed: 'Renamed',
      renameFailed: 'Rename failed',
      save: 'Save',
      saving: 'Saving…',
      newChild: 'New subtopic',
      childDraft: 'Subtopic draft',
      briefBranch: 'Light subtopic',
      viewChat: 'View conversation',
      newChildHint: 'Type in the floating window; sending creates a child node',
      floatToggle: 'Float',
      askChild: 'Ask as a subtopic',
      deleteNode: 'Delete node',
      deleteTitle: 'Delete this node?',
      deleteText: 'The node leaves the sidebar and the map. Its session log is kept and can be restored from the archive. Running work is stopped first. Child topics are kept and reattached under the nearest visible parent.',
      delete: 'Delete',
      deleting: 'Deleting…',
      deleted: 'Removed from the map; recoverable from the archive',
      deleteFailed: 'Delete failed',
      turnsTitle: 'Turns',
      turnsEmpty: 'No turns available to rewind in this node',
      turnN: 'Turn {n}',
      rewindTitle: 'Restart from this turn',
      rewindHint: 'Creates a new node with only the history before this turn. This turn and everything after it are left out. The old node is archived (recoverable).',
      rewindAction: 'Create rewound node',
      rewindConfirm: 'Restart from turn {n} and archive the old node?',
      rewound: 'Rewound node created; the old node was archived',
      rewindFailed: 'Rewind failed',
      rewindArchiveFailed: 'Rewound node created, but the old node could not be archived',
      hostStale: 'The Host half is still an older build without /mindmap/api/turns. Fully quit and restart DSH, then retry.',
      floatOpen: 'Open in floating window',
      floatFull: 'Open in main view',
      floatClose: 'Close floating window',
      floatMinimize: 'Minimize',
      floatRestore: 'Restore',
      floatMaximize: 'Maximize',
      floatRestoreSize: 'Restore size',
      floatResize: 'Drag an edge or corner to resize',
      floatUnavailable: 'This DSH version cannot embed the conversation; open it in the main view',
      floatFallback: 'The floating conversation failed to load; open it in the main view',
      floatBlank: 'New session: open it in the main view to start chatting',
      floatShortcut: 'Ctrl+Shift+M',
      floatHint: 'Select a topic and press Ctrl+Shift+M to start a subtopic float',
      mapHome: 'Map home',
      mapHomeHint: 'When on, choosing a session in the sidebar loads the map instead of switching the main panel',
      fullOpen: 'Full conversation',
      branch: 'New subtopic',
      backToParent: 'Back to parent',
      backToRoot: 'Back to root',
      bridge: 'Carry to…',
      bridgeTitle: 'Choose a topic for this conclusion',
      bridgeHint: 'Click any target topic; this only prefills its draft and never sends it.',
      bridgeSource: 'Conclusion from “{name}”',
      bridgeEmpty: 'No other topic in this map can receive the conclusion',
      copy: 'Copy summary',
      copied: 'Summary copied',
      current: 'Current',
      root: 'Root',
      aiTitle: 'AI title',
      aiTitleHint: 'Generated by the model from this topic; use ✎ to pin a title',
      degraded: 'Offline summary',
      turns: '{n} turns',
      steps: '{n} steps',
      turnsLabel: 'Turns',
      stepsLabel: 'Steps',
      justNow: 'just now',
      minutesAgo: '{n} min ago',
      hoursAgo: '{n} h ago',
      daysAgo: '{n} d ago',
      branchTitle: 'Grow a subtopic from “{name}”',
      branchHint: 'The subtopic forks at the last completed turn. When you come back, the parent keeps no transcript from the child.',
      question: 'What do you want to explore?',
      questionPlaceholder: 'e.g. Why does this protocol need a three-way handshake?',
      modeInherit: 'Inherit current context',
      modeInheritHint: 'The child continues from the full discussion — best for drilling into the current thread.',
      modeBrief: 'Brief only',
      modeBriefHint: 'The child receives only a parent summary and your question — smallest context, best for an independent concept.',
      create: 'Create and open',
      cancel: 'Cancel',
      creating: 'Creating…',
      created: 'Subtopic created. Type your question to begin',
      branchFailed: 'Could not create the subtopic',
      openFailed: 'Could not open the session',
      noTurn: 'This topic has no completed turn yet; chat one round before branching',
      questionRequired: 'Write the question first',
      summaryFailed: 'Summarization failed, try again later',
      fetchFailed: 'Summary service is unavailable; reload the page and retry',
      carry: 'Put the conclusion of “{name}” into the “{target}” draft',
      carryFailed: 'Nothing to carry yet — summarize this topic first',
      openHint: 'Double-click a card to open its conversation',
      sessionId: 'Session id',
      workspace: 'Workspace',
      updated: 'Last activity',
      parent: 'Parent',
      children: 'Direct children',
      openQuestions: 'To explore',
      overview: 'Overview',
      details: 'Details',
      close: 'Close',
      selectHint: 'Select a topic to see its details',
      summarizingCount: '{n} topics summarizing',
      allFresh: 'Everything is summarized',
    }

    function interpolate(text, vars) {
      if (vars === undefined) return text
      return text.replace(/\{(\w+)\}/g, (match, key) => (vars[key] === undefined ? match : String(vars[key])))
    }

    function makeT(dict) {
      return (key, vars) => interpolate(dict[key] ?? key, vars)
    }

    const FALLBACK_T = makeT(zh)

    /* ── tiny utilities ─────────────────────────────────────────────────── */

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

    const rafSchedule = typeof requestAnimationFrame === 'function'
      ? (callback) => requestAnimationFrame(callback)
      : (callback) => setTimeout(() => callback(Date.now()), 16)
    const rafCancel = typeof cancelAnimationFrame === 'function'
      ? (handle) => cancelAnimationFrame(handle)
      : (handle) => clearTimeout(handle)
    const clockNow = () => (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now())

    function relTime(ts, t) {
      if (typeof ts !== 'number' || !Number.isFinite(ts)) return ''
      const diff = Math.max(0, Date.now() - ts)
      if (diff < 60_000) return t('justNow')
      if (diff < 3_600_000) return t('minutesAgo', { n: Math.floor(diff / 60_000) })
      if (diff < 86_400_000) return t('hoursAgo', { n: Math.floor(diff / 3_600_000) })
      return t('daysAgo', { n: Math.floor(diff / 86_400_000) })
    }

    /** The title frozen from the node's first owned turn. Older host halves
     * have no `autoTitle`, so callers may fall back to `topic` for display. */
    function frozenTitleOf(summary) {
      if (summary === null || typeof summary !== 'object') return undefined
      const value = summary.autoTitle
      if (typeof value !== 'string' || value.trim() === '') return undefined
      return value
    }

    /** The title the plugin is allowed to write back to the Session. Only a
     * still-automatic, frozen title can be saved; a user rename always wins.
     * A failed summary refresh does not invalidate an already frozen title. */
    function autoTitleToPersist(node, summary) {
      if (node === undefined || summary === undefined || summary === null) return undefined
      if (summary.titleSource !== 'fallback' && summary.titleSource !== 'provider') return undefined
      const title = frozenTitleOf(summary)
      if (title === undefined) return undefined
      if (typeof node.title === 'string' && node.title === title) return undefined
      const current = typeof node.title === 'string' ? node.title : ''
      const summarized = typeof summary.title === 'string' ? summary.title : ''
      return summarized === current ? title : undefined
    }

    /** The model's concise topic, only when the durable title is still an
     * automatic one (fallback or an older provider title) and has not changed
     * since the summary was generated. An explicit user rename always wins. */
    function aiTitleOf(node, summary) {
      if (summary === undefined || summary === null) return undefined
      // `fallback` is the first-message snippet; `provider` is an older
      // automatic title. Both may be improved by the frozen auto title.
      if (summary.titleSource !== 'fallback' && summary.titleSource !== 'provider') return undefined
      const topic = frozenTitleOf(summary)
        ?? (summary.degraded === true ? '' : (typeof summary.topic === 'string' ? summary.topic : ''))
      if (topic === '') return undefined
      const current = typeof node.title === 'string' ? node.title : ''
      const summarized = typeof summary.title === 'string' ? summary.title : ''
      if (current === '' || summarized === current) return topic
      return undefined
    }

    function titleIsAi(node, summary) {
      return aiTitleOf(node, summary) !== undefined
    }

    /** Only a non-degraded model summary is user-facing prose. Degraded entries
     * carry no real summary (older caches may still hold inherited text). */
    function readableSummary(summary) {
      if (summary === undefined || summary === null || summary.degraded === true) return ''
      return typeof summary.summary === 'string' ? summary.summary.trim() : ''
    }

    function titleOf(node, summary) {
      /* A fallback title is just the leading words of the first human message,
       * which a fork inherits from its root. Replace it with the model topic;
       * a user rename still wins because its source and text no longer match. */
      const ai = aiTitleOf(node, summary)
      if (ai !== undefined) return ai
      if (typeof node.title === 'string' && node.title !== '') return node.title
      if (summary !== undefined && typeof summary.topic === 'string' && summary.topic !== '') return summary.topic
      return node.displayTitle ?? node.id
    }

    /** Flatten the current map tree for a mouse-driven target picker. The list
     * keeps depth-first map order and includes collapsed branches, so a target
     * does not disappear merely because its parent is collapsed. */
    function collectTopicOptions(tree, summaries) {
      const options = []
      const visit = (candidate, depth, parentId) => {
        const summary = summaries[candidate.id]
        options.push({
          id: candidate.id,
          depth,
          parentId,
          title: titleOf(candidate.node, summary),
          summary: readableSummary(summary),
        })
        for (const child of candidate.children ?? []) visit(child, depth + 1, candidate.id)
      }
      if (tree !== undefined) visit(tree, 0, undefined)
      return options
    }

    function statsOf(node) {
      const stats = node.projectionValues?.sessionStats
      return stats !== null && typeof stats === 'object' ? stats : undefined
    }

    function countTurns(node) {
      const stats = statsOf(node)
      return typeof stats?.turns === 'number' ? stats.turns : undefined
    }

    function countSteps(node) {
      const stats = statsOf(node)
      return typeof stats?.steps === 'number' ? stats.steps : undefined
    }

    function hasChildrenInTree(tree) {
      return tree.children !== undefined && tree.children.length > 0
    }

    function countDescendants(tree) {
      let total = 0
      for (const child of tree.children ?? []) total += 1 + countDescendants(child)
      return total
    }

    function containsId(tree, id) {
      if (tree.id === id) return true
      for (const child of tree.children ?? []) if (containsId(child, id)) return true
      return false
    }

    function buildForest(snapshot, includeSubagents) {
      const byId = snapshot.byId ?? {}
      const all = []
      for (const id of snapshot.ids ?? Object.keys(byId)) {
        const node = byId[id]
        if (node === undefined) continue
        if (!includeSubagents && node.origin === 'subagent') continue
        all.push(node)
      }
      const present = new Set(all.map((node) => node.id))
      const childrenOf = new Map()
      const roots = []
      for (const node of all) {
        let parentId = parentIdOf(node)
        let guard = 0
        /* A parent that is filtered out (archived, draft, hidden subagent)
         * keeps its children on the canvas by handing them to the nearest
         * visible ancestor. */
        while (parentId !== undefined && !present.has(parentId) && guard < 128) {
          const ancestor = byId[parentId]
          if (ancestor === undefined) {
            parentId = undefined
            break
          }
          parentId = parentIdOf(ancestor)
          guard += 1
        }
        if (parentId !== undefined && present.has(parentId)) {
          const siblings = childrenOf.get(parentId) ?? []
          siblings.push(node)
          childrenOf.set(parentId, siblings)
        } else {
          roots.push(node)
        }
      }
      const newestFirst = (a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)
      for (const siblings of childrenOf.values()) siblings.sort(newestFirst)
      /* Malformed lineage (a parent cycle in the local fork memory) must not
       * hide rows: whatever is unreachable from a root becomes a root. */
      const reachable = new Set()
      const markFrom = (startId) => {
        const stack = [startId]
        while (stack.length > 0) {
          const id = stack.pop()
          if (reachable.has(id)) continue
          reachable.add(id)
          for (const child of childrenOf.get(id) ?? []) stack.push(child.id)
        }
      }
      for (const root of roots) markFrom(root.id)
      for (const node of all) {
        if (reachable.has(node.id)) continue
        roots.push(node)
        markFrom(node.id)
      }
      roots.sort(newestFirst)
      const visited = new Set()
      const materialize = (node, depth) => {
        visited.add(node.id)
        const children = []
        for (const child of childrenOf.get(node.id) ?? []) {
          if (visited.has(child.id)) continue
          children.push(materialize(child, depth + 1))
        }
        return { id: node.id, node, depth, children }
      }
      return {
        roots: roots.map((node) => materialize(node, 0)),
        byId: new Map(all.map((node) => [node.id, node])),
      }
    }

    function layoutTree(root, collapsed) {
      if (root === undefined) return { items: [], edges: [], width: 0, height: 0 }
      const items = []
      const edges = []
      let cursor = 0
      /* Count all descendants once, including branches hidden by a collapsed
       * node. NodeCard used to walk its own subtree on every render, which made
       * a chain-shaped tree O(N²) per render. */
      const descendantCounts = new Map()
      const count = (tree) => {
        let total = 0
        for (const child of tree.children ?? []) total += 1 + count(child)
        descendantCounts.set(tree.id, total)
        return total
      }
      count(root)
      const walk = (tree, parent) => {
        const item = {
          ...tree,
          x: PAD + tree.depth * (NODE_W + GAP_X),
          y: 0,
          parent,
          descendants: descendantCounts.get(tree.id) ?? 0,
        }
        const kids = collapsed.has(tree.id) ? [] : tree.children
        if (kids.length > 0) {
          const childItems = kids.map((child) => walk(child, item))
          item.y = (childItems[0].y + childItems[childItems.length - 1].y) / 2
        } else {
          item.y = cursor
          cursor += NODE_H + GAP_Y
        }
        items.push(item)
        if (parent !== undefined) edges.push({ from: parent, to: item })
        return item
      }
      walk(root, undefined)
      const width = Math.max(...items.map((item) => item.x + NODE_W)) + PAD
      const height = Math.max(cursor + PAD - GAP_Y, NODE_H + PAD * 2)
      return { items, edges, width, height }
    }

    function edgePath(from, to) {
      const x1 = from.x + NODE_W
      const y1 = from.y + NODE_H / 2
      const x2 = to.x
      const y2 = to.y + NODE_H / 2
      const mid = (x1 + x2) / 2
      return `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`
    }

    function clampScale(value) {
      return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value))
    }

    function fitView(rect, layout) {
      const scale = Math.min(1.05, Math.max(0.28, Math.min((rect.width - 72) / layout.width, (rect.height - 72) / layout.height)))
      return {
        k: scale,
        x: (rect.width - layout.width * scale) / 2,
        y: (rect.height - layout.height * scale) / 2,
      }
    }

    function centerItemView(item, rect, scale) {
      return {
        k: scale,
        x: rect.width / 2 - (item.x + NODE_W / 2) * scale,
        y: rect.height / 2 - (item.y + NODE_H / 2) * scale,
      }
    }

    function zoomViewAt(view, factor, point) {
      const k = clampScale(view.k * factor)
      const ratio = k / view.k
      return {
        k,
        x: point.x - (point.x - view.x) * ratio,
        y: point.y - (point.y - view.y) * ratio,
      }
    }

    function viewTransformStyle(view) {
      return `translate(${view.x}px, ${view.y}px) scale(${view.k})`
    }

    /* ── image export ───────────────────────────────────────────────────── */

    const EXPORT_THEMES = {
      light: {
        background: '#ffffff',
        card: 'rgba(15, 23, 42, 0.04)',
        border: 'rgba(15, 23, 42, 0.16)',
        borderStrong: 'rgba(15, 23, 42, 0.28)',
        text: '#0f172a',
        sub: '#475569',
        mute: '#8a94a6',
        accent: '#4d6bfe',
        degraded: '#d97706',
        shadow: 'rgba(15, 23, 42, 0.10)',
        grid: 'rgba(15, 23, 42, 0.12)',
        font: EXPORT_FONT_FALLBACK,
      },
      dark: {
        background: '#1c1c20',
        card: 'rgba(255, 255, 255, 0.06)',
        border: 'rgba(255, 255, 255, 0.18)',
        borderStrong: 'rgba(255, 255, 255, 0.3)',
        text: '#e8e8ec',
        sub: '#b4b4bd',
        mute: '#8b8b95',
        accent: '#7c93ff',
        degraded: '#f59e0b',
        shadow: 'rgba(0, 0, 0, 0.35)',
        grid: 'rgba(255, 255, 255, 0.12)',
        font: EXPORT_FONT_FALLBACK,
      },
    }

    function parseCssColor(value) {
      if (typeof value !== 'string') return undefined
      const text = value.trim().toLowerCase()
      if (text === '') return undefined
      if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
      if (text.startsWith('#')) {
        const hex = text.slice(1)
        const expand = (part) => Number.parseInt(part.length === 1 ? part + part : part, 16)
        if ((hex.length === 3 || hex.length === 4) && /^[0-9a-f]+$/.test(hex)) {
          return {
            r: expand(hex[0]),
            g: expand(hex[1]),
            b: expand(hex[2]),
            a: hex.length === 4 ? expand(hex[3]) / 255 : 1,
          }
        }
        if ((hex.length === 6 || hex.length === 8) && /^[0-9a-f]+$/.test(hex)) {
          return {
            r: Number.parseInt(hex.slice(0, 2), 16),
            g: Number.parseInt(hex.slice(2, 4), 16),
            b: Number.parseInt(hex.slice(4, 6), 16),
            a: hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1,
          }
        }
        return undefined
      }
      const match = /^rgba?\(([^)]+)\)$/.exec(text)
      if (match === null) return undefined
      const parts = match[1].split(/[\s,/]+/).filter((part) => part !== '')
      if (parts.length < 3) return undefined
      const channel = (part) => {
        const number = Number.parseFloat(part)
        if (!Number.isFinite(number)) return 0
        const value = part.endsWith('%') ? (number / 100) * 255 : number
        return Math.max(0, Math.min(255, Math.round(value)))
      }
      const alphaPart = parts[3]
      const alpha = alphaPart === undefined
        ? 1
        : (alphaPart.endsWith('%') ? Number.parseFloat(alphaPart) / 100 : Number.parseFloat(alphaPart))
      return {
        r: channel(parts[0]),
        g: channel(parts[1]),
        b: channel(parts[2]),
        a: Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1,
      }
    }

    function cssColorOf(color) {
      const alpha = Math.round(color.a * 1000) / 1000
      return alpha >= 1
        ? `rgb(${color.r}, ${color.g}, ${color.b})`
        : `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`
    }

    function withAlpha(value, alpha) {
      const color = parseCssColor(value)
      if (color === undefined) return value
      return cssColorOf({ ...color, a: color.a * alpha })
    }

    function blendOver(foreground, background) {
      const fg = parseCssColor(foreground)
      const bg = parseCssColor(background)
      if (fg === undefined) return background
      if (bg === undefined) return foreground
      const alpha = fg.a + bg.a * (1 - fg.a)
      if (alpha <= 0) return 'rgba(0, 0, 0, 0)'
      return cssColorOf({
        r: Math.round((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / alpha),
        g: Math.round((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / alpha),
        b: Math.round((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / alpha),
        a: alpha,
      })
    }

    function luminanceOf(value) {
      const color = parseCssColor(value)
      if (color === undefined) return 0.5
      return (0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b) / 255
    }

    function exportFileName(title, now = new Date()) {
      const raw = String(title ?? '')
        .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
      let base = Array.from(raw).slice(0, 48).join('').replace(/[.\- ]+$/g, '').trim()
      if (base === '') base = 'mindmap'
      if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(base)) base = `mindmap-${base}`
      const pad = (value) => String(value).padStart(2, '0')
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
      return `${base}-${stamp}.png`
    }

    function exportScale(width, height, wanted = EXPORT_SCALE) {
      const safeWidth = Number.isFinite(width) && width > 0 ? width : 1
      const safeHeight = Number.isFinite(height) && height > 0 ? height : 1
      const desired = Number.isFinite(wanted) && wanted > 0 ? wanted : EXPORT_SCALE
      const bySide = Math.min(EXPORT_MAX_SIDE / safeWidth, EXPORT_MAX_SIDE / safeHeight)
      const byArea = Math.sqrt(EXPORT_MAX_AREA / (safeWidth * safeHeight))
      const scale = Math.min(desired, bySide, byArea)
      return Number.isFinite(scale) && scale > 0 ? scale : 1
    }

    function buildExportScene(rootTree, summaries, options = {}) {
      const t = typeof options.t === 'function' ? options.t : FALLBACK_T
      const currentId = options.currentId
      const pending = options.pending ?? {}
      if (rootTree === undefined) return { items: [], edges: [], width: 0, height: 0 }
      /* Exporting is for notes, not for the current viewport: every branch is
       * shown even when it is collapsed on the canvas. */
      const layout = layoutTree(rootTree, new Set())
      const items = layout.items.map((item) => {
        const node = item.node
        const summary = summaries?.[item.id]
        const summaryLine = readableSummary(summary)
        const turns = countTurns(node)
        const isPending = pending[item.id] === true
        const badges = []
        if (titleIsAi(node, summary)) badges.push({ kind: 'ai', text: t('aiTitle') })
        if (item.id === currentId) badges.push({ kind: 'current', text: t('current') })
        const metaBadges = []
        if (summaryLine !== '' && summary?.degraded === true) {
          metaBadges.push({ kind: 'degraded', text: t('degraded') })
        }
        if ((item.children?.length ?? 0) > 0) {
          metaBadges.push({ kind: 'count', text: String(item.children.length) })
        }
        return {
          id: item.id,
          x: item.x,
          y: item.y,
          title: titleOf(node, summary),
          summary: summaryLine,
          current: item.id === currentId,
          running: node.running === true,
          pending: isPending,
          turnsText: turns !== undefined ? t('turns', { n: turns }) : '',
          meta: isPending ? t('summarizing') : relTime(node.updatedAt, t),
          badges,
          metaBadges,
        }
      })
      return { width: layout.width, height: layout.height, items, edges: layout.edges }
    }

    function resolveExportColor(root, name, fallback) {
      if (root === null || root === undefined || typeof document === 'undefined'
        || typeof getComputedStyle !== 'function') return fallback
      let probe
      try {
        probe = document.createElement('span')
        probe.style.position = 'absolute'
        probe.style.visibility = 'hidden'
        probe.style.pointerEvents = 'none'
        probe.style.color = `var(${name})`
        root.appendChild(probe)
        const value = getComputedStyle(probe).color
        return parseCssColor(value) === undefined ? fallback : value
      } catch {
        return fallback
      } finally {
        try {
          probe?.remove?.()
        } catch {
          // The map may have unmounted during export.
        }
      }
    }

    function readExportTheme(root) {
      let prefersDark = false
      try {
        prefersDark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches
      } catch {
        // A missing matchMedia keeps the light fallback.
      }
      const fallbackText = prefersDark ? EXPORT_THEMES.dark.text : EXPORT_THEMES.light.text
      const text = resolveExportColor(root, '--mm-text', fallbackText)
      const dark = luminanceOf(text) > 0.55
      const fallback = dark ? EXPORT_THEMES.dark : EXPORT_THEMES.light

      /* The map panel itself is transparent over DSH's shell. Compose the
       * nearest ancestor backgrounds so the PNG has a solid, theme-correct
       * backdrop instead of transparency. */
      const layers = []
      let current = root
      let guard = 0
      while (current !== null && current !== undefined && guard < 64
        && typeof getComputedStyle === 'function') {
        let color
        try {
          color = parseCssColor(getComputedStyle(current).backgroundColor)
        } catch {
          color = undefined
        }
        if (color !== undefined && color.a > 0) {
          layers.push(color)
          if (color.a >= 0.999) break
        }
        current = current.parentElement ?? null
        guard += 1
      }
      let background = fallback.background
      const opaqueAt = layers.findIndex((color) => color.a >= 0.999)
      if (opaqueAt >= 0) {
        background = cssColorOf(layers[opaqueAt])
        for (let index = opaqueAt - 1; index >= 0; index -= 1) {
          background = blendOver(cssColorOf(layers[index]), background)
        }
      } else {
        for (let index = layers.length - 1; index >= 0; index -= 1) {
          background = blendOver(cssColorOf(layers[index]), background)
        }
      }

      const theme = { ...fallback, background }
      const variables = {
        card: '--mm-card',
        border: '--mm-border',
        borderStrong: '--mm-border-strong',
        text: '--mm-text',
        sub: '--mm-sub',
        mute: '--mm-mute',
        accent: '--mm-accent',
      }
      for (const [key, name] of Object.entries(variables)) {
        theme[key] = resolveExportColor(root, name, fallback[key])
      }
      theme.edge = withAlpha(theme.mute, 0.7)
      theme.grid = withAlpha(theme.border, 0.8)
      try {
        const card = root?.querySelector?.('.mm-node') ?? root
        const family = card !== undefined && card !== null && typeof getComputedStyle === 'function'
          ? getComputedStyle(card).fontFamily
          : ''
        if (typeof family === 'string' && family !== '') theme.font = family
      } catch {
        // The fallback font stack is always usable.
      }
      try {
        const degraded = root?.querySelector?.('.mm-badge[data-kind="degraded"]')
        if (degraded !== undefined && degraded !== null && typeof getComputedStyle === 'function') {
          const color = getComputedStyle(degraded).color
          if (parseCssColor(color) !== undefined) theme.degraded = color
        }
      } catch {
        // Keep the built-in warning color.
      }
      return theme
    }

    function roundedRectPath(ctx, x, y, width, height, radius) {
      const radii = Array.isArray(radius) ? radius : [radius, radius, radius, radius]
      const max = Math.min(width, height) / 2
      const [tl, tr, br, bl] = radii.map((value) => Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0)))
      ctx.beginPath()
      ctx.moveTo(x + tl, y)
      ctx.lineTo(x + width - tr, y)
      if (tr > 0) ctx.arcTo(x + width, y, x + width, y + tr, tr)
      ctx.lineTo(x + width, y + height - br)
      if (br > 0) ctx.arcTo(x + width, y + height, x + width - br, y + height, br)
      ctx.lineTo(x + bl, y + height)
      if (bl > 0) ctx.arcTo(x, y + height, x, y + height - bl, bl)
      ctx.lineTo(x, y + tl)
      if (tl > 0) ctx.arcTo(x, y, x + tl, y, tl)
      ctx.closePath()
    }

    function ellipsizeCanvasText(ctx, text, maxWidth) {
      const value = String(text ?? '')
      if (!(maxWidth > 0)) return ''
      if (ctx.measureText(value).width <= maxWidth) return value
      const chars = Array.from(value)
      while (chars.length > 0 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop()
      return `${chars.join('')}…`
    }

    function exportTextTokens(text) {
      const tokens = []
      let word = ''
      const flush = () => {
        if (word !== '') {
          tokens.push(word)
          word = ''
        }
      }
      for (const char of String(text ?? '').replace(/\s+/g, ' ').trim()) {
        if (/\s/.test(char)) {
          flush()
          tokens.push(' ')
        } else if (/[A-Za-z0-9]/.test(char)) {
          word += char
        } else {
          flush()
          tokens.push(char)
        }
      }
      flush()
      return tokens
    }

    function wrapCanvasText(ctx, text, maxWidth, maxLines, font) {
      if (font !== undefined) ctx.font = font
      const normalized = String(text ?? '').replace(/\s+/g, ' ').trim()
      if (normalized === '' || !(maxWidth > 0) || !(maxLines > 0)) return []
      const tokens = exportTextTokens(normalized)
      const lines = []
      let line = ''
      const flush = () => {
        lines.push(line.trimEnd())
        line = ''
      }
      for (const token of tokens) {
        if (token === ' ' && line === '') continue
        if (ctx.measureText(line + token).width <= maxWidth) {
          line += token
          continue
        }
        if (line !== '') {
          flush()
          if (token === ' ') continue
        }
        if (ctx.measureText(token).width <= maxWidth) {
          line = token
          continue
        }
        for (const char of Array.from(token)) {
          if (line !== '' && ctx.measureText(line + char).width > maxWidth) flush()
          line += char
        }
      }
      if (line.trim() !== '') flush()
      if (lines.length <= maxLines) return lines
      const kept = lines.slice(0, maxLines)
      const chars = Array.from(kept[maxLines - 1])
      const room = Math.max(0, maxWidth - ctx.measureText('…').width)
      while (chars.length > 0 && ctx.measureText(chars.join('')).width > room) chars.pop()
      kept[maxLines - 1] = `${chars.join('')}…`
      return kept
    }

    function exportBadgeColors(theme, kind) {
      if (kind === 'ai') return { text: theme.sub, border: theme.borderStrong }
      if (kind === 'current') return { text: theme.accent, border: withAlpha(theme.accent, 0.45) }
      if (kind === 'degraded') return { text: theme.degraded, border: withAlpha(theme.degraded, 0.4) }
      return { text: theme.mute, border: theme.border }
    }

    function exportBadgeWidth(ctx, badge, font) {
      ctx.font = font
      return Math.ceil(ctx.measureText(String(badge.text ?? '')).width) + 10
    }

    function drawExportBadge(ctx, badge, x, y, width, height, theme, font) {
      const colors = exportBadgeColors(theme, badge.kind)
      ctx.save()
      ctx.font = font
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      roundedRectPath(ctx, x, y, width, height, 5)
      ctx.lineWidth = 0.5
      ctx.strokeStyle = colors.border
      ctx.stroke()
      ctx.fillStyle = colors.text
      ctx.fillText(String(badge.text ?? ''), x + width / 2, y + height / 2 + 0.5)
      ctx.restore()
    }

    function paintMapScene(ctx, scene, theme) {
      const titleFont = `600 13px ${theme.font}`
      const bodyFont = `12px ${theme.font}`
      const metaFont = `11px ${theme.font}`
      const badgeFont = `10px ${theme.font}`
      const width = scene.width
      const height = scene.height

      ctx.save()
      ctx.fillStyle = theme.background
      ctx.fillRect(0, 0, width + 8, height + 8)
      if (theme.grid !== undefined) {
        ctx.save()
        ctx.fillStyle = theme.grid
        ctx.beginPath()
        for (let dotY = 12; dotY < height; dotY += 24) {
          for (let dotX = 12; dotX < width; dotX += 24) {
            ctx.moveTo(dotX + 1, dotY)
            ctx.arc(dotX, dotY, 1, 0, Math.PI * 2)
          }
        }
        ctx.fill()
        ctx.restore()
      }

      ctx.save()
      ctx.strokeStyle = theme.edge ?? withAlpha(theme.mute, 0.7)
      ctx.lineWidth = 1.25
      ctx.lineCap = 'round'
      for (const edge of scene.edges ?? []) {
        const x1 = edge.from.x + NODE_W
        const y1 = edge.from.y + NODE_H / 2
        const x2 = edge.to.x
        const y2 = edge.to.y + NODE_H / 2
        const mid = (x1 + x2) / 2
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.bezierCurveTo(mid, y1, mid, y2, x2, y2)
        ctx.stroke()
      }
      ctx.restore()

      for (const item of scene.items ?? []) {
        const x = item.x
        const y = item.y

        ctx.save()
        roundedRectPath(ctx, x, y, NODE_W, NODE_H, 12)
        ctx.fillStyle = theme.card
        ctx.shadowColor = theme.shadow ?? 'transparent'
        ctx.shadowBlur = 14
        ctx.shadowOffsetY = 4
        ctx.fill()
        ctx.restore()
        if (item.current === true) {
          ctx.save()
          roundedRectPath(ctx, x, y, NODE_W, NODE_H, 12)
          ctx.clip()
          roundedRectPath(ctx, x, y + 14, 3, NODE_H - 28, [0, 3, 3, 0])
          ctx.fillStyle = theme.accent
          ctx.fill()
          ctx.restore()
        }
        roundedRectPath(ctx, x, y, NODE_W, NODE_H, 12)
        ctx.lineWidth = 0.5
        ctx.strokeStyle = theme.borderStrong
        ctx.stroke()

        const dotX = x + 16
        const dotY = y + 20.5
        ctx.beginPath()
        if (item.running === true) {
          ctx.arc(dotX, dotY, 6, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(34, 197, 94, 0.18)'
          ctx.fill()
          ctx.beginPath()
          ctx.arc(dotX, dotY, 3, 0, Math.PI * 2)
          ctx.fillStyle = '#22c55e'
        } else {
          ctx.arc(dotX, dotY, 3, 0, Math.PI * 2)
          ctx.fillStyle = theme.mute
        }
        ctx.fill()

        ctx.save()
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'left'
        const topBadges = (item.badges ?? []).map((badge) => ({
          badge,
          width: exportBadgeWidth(ctx, badge, badgeFont),
        }))
        const topBadgeTotal = topBadges.reduce((total, entry) => total + entry.width, 0)
          + Math.max(0, topBadges.length - 1) * 6
        const titleMax = NODE_W - 26 - 12 - (topBadges.length > 0 ? topBadgeTotal + 6 : 0)
        ctx.font = titleFont
        ctx.fillStyle = theme.text
        ctx.fillText(ellipsizeCanvasText(ctx, item.title, Math.max(20, titleMax)), x + 25, y + 20.5)
        let badgeX = x + NODE_W - 13 - topBadgeTotal
        for (const entry of topBadges) {
          drawExportBadge(ctx, entry.badge, badgeX, y + 13, entry.width, 15, theme, badgeFont)
          badgeX += entry.width + 6
        }
        ctx.restore()

        if (typeof item.summary === 'string' && item.summary !== '') {
          ctx.save()
          ctx.textBaseline = 'middle'
          ctx.textAlign = 'left'
          ctx.fillStyle = theme.sub
          const lines = wrapCanvasText(ctx, item.summary, NODE_W - 26, 2, bodyFont)
          for (let index = 0; index < lines.length; index += 1) {
            ctx.fillText(lines[index], x + 13, y + 43.5 + index * 17)
          }
          ctx.restore()
        }

        const metaBadges = (item.metaBadges ?? []).map((badge) => ({
          badge,
          width: exportBadgeWidth(ctx, badge, badgeFont),
        }))
        const metaBadgeTotal = metaBadges.reduce((total, entry) => total + entry.width, 0)
          + Math.max(0, metaBadges.length - 1) * 6
        const rightEdge = x + NODE_W - 13
        const metaBadgeX = rightEdge - metaBadgeTotal
        ctx.save()
        ctx.textBaseline = 'middle'
        ctx.textAlign = 'left'
        let badgeCursor = metaBadgeX
        for (const entry of metaBadges) {
          drawExportBadge(ctx, entry.badge, badgeCursor, y + 86.5, entry.width, 15, theme, badgeFont)
          badgeCursor += entry.width + 6
        }
        const leftMax = (metaBadgeTotal > 0 ? metaBadgeX - 6 : rightEdge) - (x + 13)
        let cursor = x + 13
        ctx.fillStyle = theme.mute
        ctx.font = metaFont
        for (const piece of [item.turnsText, item.meta]) {
          if (typeof piece !== 'string' || piece === '') continue
          const remaining = leftMax - (cursor - x - 13)
          if (remaining <= 0) break
          const text = ellipsizeCanvasText(ctx, piece, remaining)
          if (text === '') break
          ctx.fillText(text, cursor, y + 94)
          cursor += ctx.measureText(text).width + 6
        }
        ctx.restore()
      }
      ctx.restore()
    }

    function renderExportCanvas(scene, theme, wantedScale = EXPORT_SCALE) {
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
        throw new Error('Canvas is unavailable')
      }
      const scale = exportScale(scene.width, scene.height, wantedScale)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.ceil(scene.width * scale))
      canvas.height = Math.max(1, Math.ceil(scene.height * scale))
      const ctx = canvas.getContext?.('2d') ?? null
      if (ctx === null) throw new Error('Canvas 2D is unavailable')
      ctx.scale(scale, scale)
      paintMapScene(ctx, scene, theme)
      return { canvas, scale, width: canvas.width, height: canvas.height }
    }

    function canvasToPngBlob(canvas) {
      return new Promise((resolve, reject) => {
        try {
          canvas.toBlob((blob) => {
            if (blob === null || blob === undefined) reject(new Error('PNG encoding failed'))
            else resolve(blob)
          }, 'image/png')
        } catch (error) {
          reject(error)
        }
      })
    }

    function saveBlob(blob, filename) {
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function'
        || typeof document === 'undefined') throw new Error('Downloads are unavailable')
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.style.display = 'none'
      ;(document.body ?? document.documentElement)?.appendChild(anchor)
      anchor.click()
      anchor.remove?.()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
    }

    /* The Host mints one access token per process and exposes it only through
     * the trust-fenced health route. Cross-origin pages can send requests but
     * cannot read this JSON, so they cannot obtain the token. */
    let accessToken
    let healthPromise
    let healthEpoch = 0

    async function fetchHealth(epoch) {
      const response = await fetch(`${API}/health`, { cache: 'no-store' })
      const value = await response.json().catch(() => undefined)
      if (value === undefined || value.ok !== true) throw new Error('mindmap health request failed')
      if (epoch === healthEpoch) {
        accessToken = typeof value.accessToken === 'string' && value.accessToken !== ''
          ? value.accessToken
          : undefined
      }
      return value
    }

    function loadHealth(force = false) {
      if (force) {
        healthEpoch += 1
        healthPromise = undefined
        accessToken = undefined
      }
      const epoch = healthEpoch
      if (healthPromise === undefined) {
        const pending = fetchHealth(epoch).finally(() => {
          if (healthPromise === pending) healthPromise = undefined
        })
        healthPromise = pending
      }
      return healthPromise
    }

    async function ensureAccessToken(force = false) {
      if (accessToken !== undefined && !force) return accessToken
      const value = await loadHealth(force)
      return accessToken ?? (typeof value.accessToken === 'string' ? value.accessToken : undefined)
    }

    function postApi(method, payload, token) {
      return fetch(`${API}/${method}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token === undefined ? {} : { 'x-mindmap-token': token }),
        },
        body: JSON.stringify(payload ?? {}),
      })
    }

    async function api(method, payload) {
      let token = await ensureAccessToken()
      let response = await postApi(method, payload, token)
      if (response.status === 401 || response.status === 403) {
        token = await ensureAccessToken(true)
        response = await postApi(method, payload, token)
      }
      const value = await response.json().catch(() => undefined)
      if (value === undefined) throw new Error(`mindmap ${method}: invalid response`)
      if (value.ok !== true) throw new Error(value.error?.message ?? `mindmap ${method} failed`)
      return value
    }

    /* A fresh fork is inserted as a provisional blank row. A seeded child with
     * inherited turns is not actually blank, but DSH's sidebar hides blank rows
     * and its conversation content hides the transcript behind the blank hero.
     * Pull the child's authoritative projections (and list summary) before
     * opening it so both surfaces see the inherited history immediately. */
    async function refreshForkedChild(ctx, childId) {
      const sessions = ctx.sessions
      try {
        if (typeof sessions?.refreshProjections === 'function') await sessions.refreshProjections(childId)
      } catch {
        // The list refresh below can still lower the provisional blank flag.
      }
      try {
        if (typeof sessions?.refresh === 'function') await sessions.refresh()
      } catch {
        // The fork succeeded; a failed list refresh must not discard it.
      }
    }

    function isForkUnavailable(error) {
      const code = error?.rpcError?.code ?? error?.code
      const message = error instanceof Error ? error.message : String(error)
      return code === 'session/fork-unavailable' || /fork-unavailable|no completed turn/i.test(message)
    }

    /* Fork without losing the source's history. DSH's default cut needs a
     * completed turn; a source that only has an open/incomplete turn used to
     * fall back to `atSeq: 0`, which silently made an empty child. Use the
     * last observed event instead, and only use the seed-only cut when the
     * source has no events at all. */
    async function forkChild(ctx, parentId, brief) {
      /* DSH's title increment makes a new draft distinguishable from its parent
       * in the sidebar (the float is hidden from the map until its first
       * message). The child already exists if the title rename alone fails,
       * so keep its id instead of creating a second orphan. */
      const forkAt = async (atSeq) => {
        let created
        try {
          const childId = await ctx.sessions.fork({
            sessionId: parentId,
            increaseTitle: true,
            ...(atSeq === undefined ? {} : { atSeq }),
            onCreated: (id) => { created = id },
          })
          return { childId, brief: atSeq === 0 }
        } catch (error) {
          if (created !== undefined) return { childId: created, brief: atSeq === 0 }
          throw error
        }
      }
      if (brief) return forkAt(0)
      try {
        return await forkAt(undefined)
      } catch (error) {
        if (!isForkUnavailable(error)) throw error
        let lastSeq
        try {
          const payload = await api('turns', { sessionId: parentId })
          if (Number.isSafeInteger(payload.capturedThroughSeq) && payload.capturedThroughSeq >= 0) {
            lastSeq = payload.capturedThroughSeq
          }
        } catch {
          // Fall through to the seed-only cut.
        }
        if (lastSeq !== undefined) return forkAt(lastSeq)
        return forkAt(0)
      }
    }

    /* A forked child that inherited completed turns is a real conversation
     * even before its first own message. Only a seed-only child needs the
     * hero; the inherited child must show its transcript. */
    function shouldShowHero(node, mode, brief) {
      return node?.blank === true && !(mode === 'child' && brief !== true)
    }

    /* DSH 0.3's conversation binding follows the Session's event source only
     * while some reference holds the `conversation` retain facet. */
    const FLOAT_RETAIN_OPTIONS = Object.freeze({
      source: 'mindmap-float',
      facets: Object.freeze({ conversation: true }),
    })

    function isChildEngaged(snapshot) {
      return snapshot?.promptAttempted === true || snapshot?.running === true
    }

    /* Hide an unstarted fork from the map, but never hide the child the user
     * just sent into. DSH can leave a blank flag on the list row while the
     * Agent is already running, so running/active-chat children stay visible. */
    function isHiddenDraft(node, id, draftId, activeChatId, selectedId) {
      if (id === draftId) return id !== selectedId
      if (node.blank !== true || parentIdOf(node) === undefined) return false
      return id !== activeChatId && id !== selectedId && node.running !== true
    }

    /* DSH persists the selected Session here. `retainedBy.mainView` is only a
     * fallback: a selection switch briefly holds both the old and new main
     * references, and the client list can therefore contain a stale first row. */
    function selectedSessionIdFromStorage() {
      const stored = readStorage('dsh.sessions.current')
      if (stored === null || typeof stored !== 'object') return undefined
      return typeof stored.sessionId === 'string' && stored.sessionId !== '' ? stored.sessionId : undefined
    }

    /* A seeded child opens on its own suffix (just the fork marker), so the
     * official Chat first shows an empty window with a "load earlier" control.
     * Pull the inherited pages through the Session API before the user has to
     * click it; the Chat then renders the inherited transcript immediately. */
    async function preloadOlderHistory(reference, pageLimit = 3) {
      try {
        await reference.ready
      } catch {
        return
      }
      for (let page = 0; page < pageLimit; page += 1) {
        let session
        try {
          session = reference.binding.session
        } catch {
          return
        }
        if (typeof session?.loadOlder !== 'function' || typeof session?.getSnapshot !== 'function') return
        const snapshot = session.getSnapshot()
        if (snapshot?.hasMore !== true || snapshot.loadingOlder === true || snapshot.openState !== 'open') return
        try {
          await session.loadOlder()
        } catch {
          return
        }
      }
    }

    async function openSession(ctx, id) {
      const workspace = ctx.get('uiWorkspace')
      if (workspace !== undefined && typeof workspace.openSession === 'function') {
        workspace.openSession(id)
        return true
      }
      try {
        ctx.sessions.retain(id, { source: 'mainView', facets: { conversation: true } })
        ctx.layout?.selectPanel?.(null)
        return true
      } catch {
        return false
      }
    }

    /* DSH 0.3's Conversation factory requires an onWorkspaceSelected callback
     * even though the mind-map float opens it directly in the active phase. */
    function openWorkspaceFrom(ctx, workspaceId, beforeOpen) {
      try {
        const workspace = ctx.get?.('uiWorkspace') ?? ctx.uiWorkspace
        if (typeof workspace?.openWorkspace === 'function') {
          const result = workspace.openWorkspace(workspaceId, beforeOpen)
          if (result !== undefined && typeof result.then === 'function') return result
        }
      } catch {
        // Opening a workspace from the embedded hero is best-effort.
      }
      return Promise.resolve()
    }

    async function renameSession(ctx, id, title) {
      const result = await ctx.sessions.using(id, { source: 'mindmap' }, (reference) =>
        reference.binding.session.rename(title))
      if (result !== undefined && result.ok === false) {
        throw new Error(result.error?.message ?? 'rename failed')
      }
    }

    async function prefillDraft(ctx, id, text, whenDraftExists) {
      const conversation = ctx.get('conversation')
      const input = conversation?.input
      if (input === undefined || typeof input.requestDraftInitialization !== 'function') return false
      for (let attempt = 0; attempt < 50; attempt += 1) {
        const binding = ctx.sessions.binding?.(id)
        if (binding !== undefined) {
          try {
            const outcome = input.requestDraftInitialization(binding, {
              prompt: text,
              whenDraftExists: whenDraftExists ?? 'replace',
            })
            if (outcome !== 'blocked') return true
          } catch {
            // The session shell may still be mounting; retry briefly.
          }
        }
        await sleep(100)
      }
      return false
    }

    /* DSH 0.3 exposes the semantic draft as `{ text, references, ... }`; older
     * builds returned the plain clipboard text. Read either shape. */
    function draftTextOf(shell) {
      try {
        const snapshot = shell?.draftSnapshot
        if (typeof snapshot === 'string') return snapshot
        if (snapshot !== null && typeof snapshot === 'object' && typeof snapshot.text === 'string') return snapshot.text
        const state = shell?.state?.getSnapshot?.()
        if (state !== null && typeof state === 'object' && typeof state.draft === 'string') return state.draft
      } catch {
        // The input shell may be between session generations.
      }
      return ''
    }

    /* ── React hooks / components ───────────────────────────────────────── */

    function useSessionList(ctx) {
      const store = ctx.sessions.list
      return React.useSyncExternalStore(
        React.useCallback((listener) => store.subscribe(listener), [store]),
        React.useCallback(() => store.getSnapshot(), [store]),
      )
    }

    function IconMindmap({ size = 16 }) {
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': 'true' },
        h('rect', { x: 1, y: 6.2, width: 4.4, height: 3.6, rx: 1.1, stroke: 'currentColor', strokeWidth: 1.1 }),
        h('rect', { x: 10.6, y: 1, width: 4.4, height: 3.4, rx: 1.1, stroke: 'currentColor', strokeWidth: 1.1 }),
        h('rect', { x: 10.6, y: 6.1, width: 4.4, height: 3.4, rx: 1.1, stroke: 'currentColor', strokeWidth: 1.1 }),
        h('rect', { x: 10.6, y: 11.2, width: 4.4, height: 3.4, rx: 1.1, stroke: 'currentColor', strokeWidth: 1.1 }),
        h('path', { d: 'M5.4 8h2.4M7.8 2.7v10.6M7.8 2.7h2.8M7.8 8h2.8M7.8 13.3h2.8', stroke: 'currentColor', strokeWidth: 1.1, strokeLinecap: 'round' }),
      )
    }

    const NodeCard = (React.memo ?? ((component) => component))(function NodeCard({ item, summary, pending, selected, current, collapsed, t, onSelect, onOpen, onFloat, onBranch, onRename, onDelete, onToggle }) {
      const node = item.node
      const label = titleOf(node, summary)
      const aiTitle = titleIsAi(node, summary)
      const summaryLine = readableSummary(summary)
      const turns = countTurns(node)
      const kids = item.descendants !== undefined ? item.descendants : countDescendants(item)
      return h(
        'div',
        {
          className: 'mm-node',
          style: { left: item.x, top: item.y },
          role: 'button',
          tabIndex: 0,
          'aria-label': label,
          'data-node-id': item.id,
          'data-selected': selected === true,
          'data-current': current === true,
          onClick: () => onSelect(item.id),
          onKeyDown: (event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              onFloat(item.id)
            } else if (event.key === ' ') {
              event.preventDefault()
              onSelect(item.id)
            }
          },
        },
        h(
          'div',
          { className: 'mm-nodeTop' },
          h('span', { className: 'mm-dot', 'data-running': node.running === true }),
          h('span', { className: 'mm-nodeTitle' }, label),
          aiTitle ? h('span', { className: 'mm-badge', 'data-kind': 'ai', title: t('aiTitleHint') }, t('aiTitle')) : null,
          current === true ? h('span', { className: 'mm-badge', 'data-kind': 'current' }, t('current')) : null,
        ),
        summaryLine !== '' ? h('div', { className: 'mm-nodeSummary' }, summaryLine) : null,
        h(
          'div',
          { className: 'mm-nodeMeta' },
          turns !== undefined ? h('span', null, t('turns', { n: turns })) : null,
          pending === true
            ? h('span', { className: 'mm-spinner' }, h('span', { className: 'mm-spin' }), ` ${t('summarizing')}`)
            : h('span', null, relTime(node.updatedAt, t)),
          h('span', { className: 'mm-spacer' }),
          summaryLine !== '' && summary?.degraded === true
            ? h('span', { className: 'mm-badge', 'data-kind': 'degraded' }, t('degraded'))
            : null,
          hasChildrenInTree(item) && collapsed === false ? h('span', { className: 'mm-badge' }, `${item.children.length}`) : null,
          hasChildrenInTree(item) && collapsed === true
            ? h('button', {
                type: 'button',
                className: 'mm-nodeTool',
                style: { position: 'static', width: '20px', height: '18px', opacity: 1, marginLeft: '2px' },
                title: t('expandAll'),
                onClick: (event) => {
                  event.stopPropagation()
                  onToggle(item.id)
                },
              }, `+${kids}`)
            : null,
        ),
        h(
          'div',
          { className: 'mm-nodeTools' },
          h('button', {
            type: 'button',
            className: 'mm-nodeTool',
            title: t('rename'),
            onClick: (event) => {
              event.stopPropagation()
              onRename(item.id)
            },
          }, '✎'),
          h('button', {
            type: 'button',
            className: 'mm-nodeTool',
            title: t('floatOpen'),
            onClick: (event) => {
              event.stopPropagation()
              onFloat(item.id)
            },
          }, '◱'),
          h('button', {
            type: 'button',
            className: 'mm-nodeTool',
            title: t('branch'),
            onClick: (event) => {
              event.stopPropagation()
              onBranch(item.id)
            },
          }, '+'),
          hasChildrenInTree(item)
            ? h('button', {
                type: 'button',
                className: 'mm-nodeTool',
                title: collapsed === true ? t('expandAll') : t('collapseAll'),
                onClick: (event) => {
                  event.stopPropagation()
                  onToggle(item.id)
                },
              }, collapsed === true ? '▾' : '−')
            : null,
          h('button', {
            type: 'button',
            className: 'mm-nodeTool',
            'data-danger': 'true',
            title: t('deleteNode'),
            'aria-label': t('deleteNode'),
            onClick: (event) => {
              event.stopPropagation()
              onDelete(item.id)
            },
          }, '🗑'),
        ),
      )
    }, (previous, next) => {
      const a = previous.item
      const b = next.item
      const an = a.node
      const bn = b.node
      if (previous.onSelect !== next.onSelect
        || previous.onOpen !== next.onOpen
        || previous.onFloat !== next.onFloat
        || previous.onBranch !== next.onBranch
        || previous.onRename !== next.onRename
        || previous.onDelete !== next.onDelete
        || previous.onToggle !== next.onToggle
        || previous.t !== next.t) return false
      if (previous.summary !== next.summary
        || previous.pending !== next.pending
        || previous.selected !== next.selected
        || previous.current !== next.current
        || previous.collapsed !== next.collapsed) return false
      if (a.id !== b.id || a.x !== b.x || a.y !== b.y) return false
      if (a.descendants !== b.descendants) return false
      if ((a.children?.length ?? 0) !== (b.children?.length ?? 0)) return false
      if (an === bn) return true
      if (an.id !== bn.id || an.running !== bn.running || an.updatedAt !== bn.updatedAt) return false
      if (an.title !== bn.title || an.displayTitle !== bn.displayTitle) return false
      if (an.projectionValues?.sessionStats?.turns !== bn.projectionValues?.sessionStats?.turns) return false
      return true
    })

    const MapEdges = (React.memo ?? ((component) => component))(function MapEdges({ edges, width, height, selectedId }) {
      return h(
        'svg',
        { className: 'mm-edges', width, height, 'aria-hidden': 'true' },
        edges.map((edge, index) => h('path', {
          key: index,
          className: 'mm-edge',
          d: edgePath(edge.from, edge.to),
          'data-active': selectedId === edge.to.id,
        })),
      )
    }, (previous, next) => {
      if (previous.selectedId !== next.selectedId
        || previous.width !== next.width
        || previous.height !== next.height) return false
      if (previous.edges === next.edges) return true
      if (previous.edges.length !== next.edges.length) return false
      for (let index = 0; index < previous.edges.length; index += 1) {
        const left = previous.edges[index]
        const right = next.edges[index]
        if (left.to.id !== right.to.id
          || left.from.x !== right.from.x
          || left.from.y !== right.from.y
          || left.to.x !== right.to.x
          || left.to.y !== right.to.y) return false
      }
      return true
    })

    function Drawer({ item, summary, pending, t, ctx, current, bridgeCount, onClose, onOpen, onFloat, onChild, onBranch, onRename, onRefresh, onBridge, toast }) {
      const node = item.node
      const label = titleOf(node, summary)
      const aiTitle = titleIsAi(node, summary)
      const summaryText = readableSummary(summary)
      const turns = countTurns(node)
      const steps = countSteps(node)
      const parentId = parentIdOf(node)
      const openQuestions = Array.isArray(summary?.open) ? summary.open : []
      return h(
        'aside',
        { className: 'mm-drawer', 'aria-label': t('details') },
        h(
          'div',
          { className: 'mm-drawerHead' },
          h('h2', { className: 'mm-drawerTitle' }, label),
          aiTitle ? h('span', { className: 'mm-badge', 'data-kind': 'ai', title: t('aiTitleHint') }, t('aiTitle')) : null,
          h('button', { type: 'button', className: 'mm-btn icon', title: t('close'), onClick: onClose }, '×'),
        ),
        h(
          'div',
          { className: 'mm-drawerBody' },
          h(
            'div',
            { className: 'mm-actions' },
            h('button', { type: 'button', className: 'mm-btn primary', onClick: () => onChild(node.id, false) }, `＋ ${t('newChild')}`),
            h('button', { type: 'button', className: 'mm-btn', onClick: () => onFloat(node.id) }, `◱ ${t('viewChat')}`),
            h('button', { type: 'button', className: 'mm-btn', onClick: () => onRename(node.id) }, `✎ ${t('rename')}`),
            h('button', { type: 'button', className: 'mm-btn', onClick: () => onChild(node.id, true) }, t('briefBranch')),
            h('button', { type: 'button', className: 'mm-btn', onClick: () => onOpen(node.id) }, t('floatFull')),
            typeof parentId === 'string'
              ? h('button', {
                  type: 'button',
                  className: 'mm-btn',
                  onClick: () => onFloat(parentId),
                }, `↑ ${t('backToParent')}`)
              : null,
          ),
          h(
            'div',
            null,
            h('div', { className: 'mm-kicker' }, t('overview')),
            h('p', { className: 'mm-summary' }, summaryText !== ''
              ? summaryText
              : pending === true ? t('summarizing') : t('noSummary')),
            pending === true
              ? h('div', { className: 'mm-emptyLine', style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                  h('span', { className: 'mm-spin' }), t('summarizing'))
              : null,
          ),
          openQuestions.length > 0
            ? h(
                'div',
                null,
                h('div', { className: 'mm-kicker' }, t('openQuestions')),
                h('ul', { className: 'mm-openList' }, openQuestions.map((question, index) => h('li', { key: index }, question))),
              )
            : null,
          h(
            'div',
            { className: 'mm-actions' },
            h('button', {
              type: 'button',
              className: 'mm-btn',
              disabled: pending === true,
              onClick: () => onRefresh(node.id),
            }, pending === true ? t('summarizing') : t('refreshOne')),
            summaryText !== ''
              ? h('button', {
                  type: 'button',
                  className: 'mm-btn',
                  onClick: async () => {
                    try {
                      await navigator.clipboard.writeText(`${label}\n${summaryText}`)
                      toast(t('copied'))
                    } catch {
                      toast(t('summaryFailed'))
                    }
                  },
                }, t('copy'))
              : null,
            bridgeCount > 0
              ? h('button', {
                  type: 'button',
                  className: 'mm-btn',
                  disabled: summaryText === '',
                  title: summaryText === '' ? t('carryFailed') : t('bridgeHint'),
                  onClick: () => onBridge(node.id),
                }, `↩ ${t('bridge')}`)
              : null,
          ),
          h(
            'div',
            null,
            h('div', { className: 'mm-kicker' }, t('details')),
            h(
              'dl',
              { className: 'mm-facts' },
              current === true
                ? h('div', { className: 'mm-fact' }, h('dt', null, t('current')), h('dd', null, '●'))
                : null,
              turns !== undefined
                ? h('div', { className: 'mm-fact' }, h('dt', null, t('turnsLabel')), h('dd', null, turns))
                : null,
              steps !== undefined
                ? h('div', { className: 'mm-fact' }, h('dt', null, t('stepsLabel')), h('dd', null, steps))
                : null,
              typeof node.updatedAt === 'number'
                ? h('div', { className: 'mm-fact' }, h('dt', null, t('updated')), h('dd', null, relTime(node.updatedAt, t)))
                : null,
              typeof node.cwd === 'string' && node.cwd !== ''
                ? h('div', { className: 'mm-fact' }, h('dt', null, t('workspace')), h('dd', { className: 'mm-code' }, node.cwd))
                : null,
              typeof parentId === 'string'
                ? h('div', { className: 'mm-fact' }, h('dt', null, t('parent')), h('dd', { className: 'mm-code' }, parentId))
                : null,
              h('div', { className: 'mm-fact' }, h('dt', null, t('sessionId')), h('dd', { className: 'mm-code' }, node.id)),
            ),
          ),
        ),
      )
    }

    /* ── floating conversation ──────────────────────────────────────────── */

    const MAP_HOME_KEY = 'dsh-mindmap.mapHome'
    const FLOAT_KEY = 'dsh-mindmap.float.v2'
    const FLOAT_STATE_KEY = 'dsh-mindmap.floatState.v1'
    const FORK_PARENTS_KEY = 'dsh-mindmap.forkParents.v1'
    const SAVED_TITLES_KEY = 'dsh-mindmap.savedTitles.v1'
    /* DSH's list snapshot does not always expose parentId for a fresh fork
     * (the open branch can still be missing it). The plugin knows the parent
     * when it creates a child, so remember that local fact for the sidebar
     * tree without rewriting any session data. */
    const FORK_PARENTS = (() => {
      const stored = readStorage(FORK_PARENTS_KEY)
      return stored !== undefined && stored !== null && typeof stored === 'object' ? { ...stored } : {}
    })()
    const MODE = {
      mapHome: true,
      bypass: false,
      onSessionSelect: undefined,
      showMap: undefined,
      suspendMap: undefined,
      ensureMap: undefined,
    }

    function readStorage(key) {
      try {
        const raw = localStorage.getItem(key)
        return raw === null ? undefined : JSON.parse(raw)
      } catch {
        return undefined
      }
    }

    function writeStorage(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // Private windows and quota failures must not break the map.
      }
    }

    function rememberForkParent(childId, parentId) {
      if (typeof childId !== 'string' || typeof parentId !== 'string' || childId === parentId) return
      if (FORK_PARENTS[childId] === parentId) return
      FORK_PARENTS[childId] = parentId
      writeStorage(FORK_PARENTS_KEY, FORK_PARENTS)
      notifyForkParents()
    }

    function forgetForkParent(id) {
      if (typeof id !== 'string' || FORK_PARENTS[id] === undefined) return
      delete FORK_PARENTS[id]
      writeStorage(FORK_PARENTS_KEY, FORK_PARENTS)
      notifyForkParents()
    }

    /* The list snapshot's `parentId` only exists when DSH persisted a
     * `parentSession` on the session header, and current `sessions.fork()`
     * deliberately leaves that field out for ordinary forks. The plugin knows
     * the parent when it creates a child, so both the sidebar tree and the map
     * must read that local fork memory as the fallback. */
    function parentIdOf(node) {
      if (node === null || typeof node !== 'object') return undefined
      const direct = typeof node.parentId === 'string' ? node.parentId : undefined
      const remembered = typeof node.id === 'string' ? FORK_PARENTS[node.id] : undefined
      const parentId = direct ?? remembered
      if (typeof parentId !== 'string' || parentId === '' || parentId === node.id) return undefined
      return parentId
    }

    const FORK_PARENT_LISTENERS = new Set()

    /* Reading FORK_PARENTS directly would leave memoized trees stale when the
     * map learns a parent after the list snapshot arrived (page reload with a
     * child draft, rewind, a delayed fork). Subscribers re-render the map. */
    function notifyForkParents() {
      for (const listener of FORK_PARENT_LISTENERS) {
        try {
          listener()
        } catch {
          // A broken listener must not stop the remaining ones.
        }
      }
    }

    function subscribeForkParents(listener) {
      FORK_PARENT_LISTENERS.add(listener)
      return () => {
        FORK_PARENT_LISTENERS.delete(listener)
      }
    }

    function readMapHome() {
      const stored = readStorage(MAP_HOME_KEY)
      return typeof stored === 'boolean' ? stored : true
    }

    function loadGeometry() {
      const stored = readStorage(FLOAT_KEY)
      if (stored !== undefined && typeof stored === 'object' && stored !== null
        && ['x', 'y', 'w', 'h'].every((key) => Number.isFinite(stored[key]))) {
        return { x: stored.x, y: stored.y, w: stored.w, h: stored.h }
      }
      return undefined
    }

    function readFloatMinimized() {
      const stored = readStorage(FLOAT_KEY)
      return stored !== undefined && stored !== null && stored.minimized === true
    }

    function readFloatState() {
      const stored = readStorage(FLOAT_STATE_KEY)
      if (stored === undefined || stored === null || typeof stored !== 'object') return undefined
      if (stored.open !== true && stored.open !== false) return undefined
      return {
        open: stored.open === true && typeof stored.sessionId === 'string',
        sessionId: typeof stored.sessionId === 'string' ? stored.sessionId : undefined,
        mode: stored.mode === 'child' ? 'child' : 'chat',
        parentId: typeof stored.parentId === 'string' ? stored.parentId : undefined,
        brief: stored.brief === true,
        maximized: stored.maximized === true,
        startedAt: typeof stored.startedAt === 'number' ? stored.startedAt : 0,
      }
    }

    function clampBox(box, bounds) {
      const width = Math.max(400, Math.min(box.w, Math.max(400, bounds.width - 16)))
      const height = Math.max(280, Math.min(box.h, Math.max(280, bounds.height - 16)))
      const x = Math.max(8, Math.min(box.x, Math.max(8, bounds.width - width - 8)))
      const y = Math.max(8, Math.min(box.y, Math.max(8, bounds.height - height - 8)))
      return { x, y, w: width, h: height }
    }

    /** Retain the selected Session for the float; release it when the target changes. */
    function useSessionReference(ctx, sessionId) {
      const [reference, setReference] = useState(undefined)
      useEffect(() => {
        if (sessionId === undefined || typeof ctx.sessions?.retain !== 'function') {
          setReference(undefined)
          return undefined
        }
        let next
        try {
          next = ctx.sessions.retain(sessionId, FLOAT_RETAIN_OPTIONS)
        } catch {
          setReference(undefined)
          return undefined
        }
        setReference(next)
        return () => {
          setReference(undefined)
          try {
            next.release()
          } catch {
            // The controller may already have retired the generation.
          }
        }
      }, [ctx, sessionId])
      return reference
    }

    class FloatBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }

      static getDerivedStateFromError() {
        return { failed: true }
      }

      componentDidCatch(error) {
        console.error('[mindmap] floating conversation crashed:', error)
      }

      render() {
        return this.state.failed ? this.props.fallback : this.props.children
      }
    }

    function FloatingConversation({
      sessionId,
      node,
      parentLabel,
      summary,
      mode,
      brief,
      t,
      ctx,
      SessionProvider,
      renderFactorySlot,
      initialGeometry,
      minimized,
      maximized,
      boundsRef,
      onGeometry,
      onMinimize,
      onRestore,
      onMaximize,
      onRestoreSize,
      onNewChild,
      onChildEngaged,
      onRename,
      onDelete,
      onTurns,
      onClose,
      onFull,
    }) {
      const reference = useSessionReference(ctx, sessionId)
      const preloadedRef = useRef(undefined)
      const onChildEngagedRef = useRef(onChildEngaged)
      onChildEngagedRef.current = onChildEngaged
      const [box, setBox] = useState(initialGeometry ?? { x: 48, y: 56, w: 560, h: 600 })
      const boxRef = useRef(initialGeometry ?? { x: 48, y: 56, w: 560, h: 600 })
      const dragRef = useRef(undefined)
      const resizeRef = useRef(undefined)
      const frameRef = useRef(null)
      boxRef.current = box

      /* DSH seeds an open child at its own suffix; load the inherited pages
       * before asking the user to click the Chat's "load earlier" control. */
      useEffect(() => {
        if (reference === undefined || sessionId === undefined) return undefined
        if (preloadedRef.current === sessionId) return undefined
        if (mode !== 'child' && parentIdOf(node ?? { id: sessionId }) === undefined) return undefined
        preloadedRef.current = sessionId
        void preloadOlderHistory(reference)
        return undefined
      }, [reference, sessionId, mode, node])

      /* Settle from the Session snapshot, not only from the client list row:
       * a brand-new fork's row can be missing/stale while its own turn starts. */
      useEffect(() => {
        if (mode !== 'child' || reference === undefined || sessionId === undefined) return undefined
        let session
        try {
          session = reference.binding.session
        } catch {
          return undefined
        }
        if (typeof session?.getSnapshot !== 'function') return undefined
        const check = () => {
          const snapshot = session.getSnapshot()
          if (isChildEngaged(snapshot)) onChildEngagedRef.current?.(sessionId)
        }
        check()
        return typeof session.subscribe === 'function' ? session.subscribe(check) : undefined
      }, [mode, reference, sessionId])

      useEffect(() => {
        const frame = frameRef.current
        if (frame !== null) frame.focus({ preventScroll: true })
        const bounds = boundsRef.current?.getBoundingClientRect()
        if (bounds === undefined || bounds.width < 80) return
        let next
        if (initialGeometry === undefined) {
          const margin = 28
          const header = boundsRef.current?.querySelector?.('.mm-head')
          const headerHeight = header?.getBoundingClientRect?.().height ?? 56
          const width = Math.max(400, Math.round(bounds.width - margin * 2))
          const height = Math.max(280, Math.round(bounds.height - headerHeight - margin * 2))
          next = clampBox({
            x: margin,
            y: headerHeight + margin,
            w: width,
            h: height,
          }, bounds)
        } else {
          next = clampBox(initialGeometry, bounds)
        }
        setBox(next)
        boxRef.current = next
      }, [])

      const beginDrag = (event) => {
        if (maximized) return
        if (event.button !== 0) return
        const target = event.target
        if (target !== null && typeof target.closest === 'function' && target.closest('button') !== null) return
        event.preventDefault()
        event.stopPropagation()
        const bounds = boundsRef.current?.getBoundingClientRect()
        dragRef.current = { x: event.clientX, y: event.clientY, box: boxRef.current, bounds }
        event.currentTarget.setPointerCapture?.(event.pointerId)
      }

      const moveDrag = (event) => {
        const drag = dragRef.current
        if (drag === undefined) return
        const raw = {
          ...drag.box,
          x: drag.box.x + event.clientX - drag.x,
          y: drag.box.y + event.clientY - drag.y,
        }
        const next = drag.bounds === undefined ? raw : clampBox(raw, drag.bounds)
        boxRef.current = next
        setBox(next)
      }

      const endDrag = (event) => {
        if (dragRef.current === undefined) return
        dragRef.current = undefined
        try {
          event.currentTarget.releasePointerCapture?.(event.pointerId)
        } catch {
          // The pointer may already be gone; the geometry is still saved.
        }
        onGeometry(boxRef.current)
      }

      const beginResize = (event, direction) => {
        if (event.button !== 0) return
        event.preventDefault()
        event.stopPropagation()
        const bounds = boundsRef.current?.getBoundingClientRect()
        resizeRef.current = {
          x: event.clientX,
          y: event.clientY,
          box: boxRef.current,
          bounds,
          direction,
        }
        try {
          event.currentTarget.setPointerCapture?.(event.pointerId)
        } catch {
          // Synthetic pointer events may not have a capturable pointer id.
        }
      }

      const moveResize = (event) => {
        const resize = resizeRef.current
        if (resize === undefined) return
        const dx = event.clientX - resize.x
        const dy = event.clientY - resize.y
        const direction = resize.direction
        let { x, y, w, h } = resize.box
        if (direction.includes('e')) w = resize.box.w + dx
        if (direction.includes('s')) h = resize.box.h + dy
        if (direction.includes('w')) {
          x = resize.box.x + dx
          w = resize.box.w - dx
        }
        if (direction.includes('n')) {
          y = resize.box.y + dy
          h = resize.box.h - dy
        }
        const minWidth = 400
        const minHeight = 280
        if (w < minWidth) {
          if (direction.includes('w')) x = resize.box.x + resize.box.w - minWidth
          w = minWidth
        }
        if (h < minHeight) {
          if (direction.includes('n')) y = resize.box.y + resize.box.h - minHeight
          h = minHeight
        }
        let next = { x, y, w, h }
        if (resize.bounds !== undefined) {
          const gutter = 8
          x = Math.max(gutter, Math.min(x, resize.bounds.width - minWidth - gutter))
          y = Math.max(gutter, Math.min(y, resize.bounds.height - minHeight - gutter))
          w = Math.max(minWidth, Math.min(w, resize.bounds.width - x - gutter))
          h = Math.max(minHeight, Math.min(h, resize.bounds.height - y - gutter))
          next = { x, y, w, h }
        }
        boxRef.current = next
        setBox(next)
      }

      const endResize = (event) => {
        if (resizeRef.current === undefined) return
        resizeRef.current = undefined
        try {
          event.currentTarget.releasePointerCapture?.(event.pointerId)
        } catch {
          // The pointer may already be gone; the geometry is still saved.
        }
        onGeometry(boxRef.current)
      }

      const resizeHandles = maximized ? [] : ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((direction) =>
        h('div', {
          key: direction,
          className: 'mm-resize',
          'data-dir': direction,
          title: t('floatResize'),
          onPointerDown: (event) => beginResize(event, direction),
          onPointerMove: moveResize,
          onPointerUp: endResize,
          onPointerCancel: endResize,
        }))

      const label = titleOf(node ?? { id: sessionId }, summary)
      const child = mode === 'child'
      const heading = child
        ? `${t('newChild')}${parentLabel === undefined ? '' : ` · ${parentLabel}`}`
        : label
      const canEmbed = typeof SessionProvider === 'function' && typeof renderFactorySlot === 'function'
      const hero = shouldShowHero(node, mode, brief)
      const fallbackText = canEmbed ? t('floatFallback') : t('floatUnavailable')
      const fallback = h(
        'div',
        { className: 'mm-floatFallback' },
        h('p', null, fallbackText),
        h('button', { type: 'button', className: 'mm-btn primary', onClick: onFull }, t('floatFull')),
      )
      const content = reference !== undefined && canEmbed
        ? h(
            FloatBoundary,
            { fallback },
            h(
              SessionProvider,
              {
                key: sessionId,
                session: reference,
                empty: () => fallback,
              },
              renderFactorySlot(
                'conversation.content',
                {
                  variant: 'embedded',
                  phase: hero ? 'hero' : 'active',
                  hero,
                  onWorkspaceSelected: (workspaceId, beforeOpen) => openWorkspaceFrom(ctx, workspaceId, beforeOpen),
                },
                { fallback },
              ),
            ),
          )
        : fallback

      return h(
        'section',
        {
          ref: frameRef,
          className: 'mm-float',
          style: maximized
            ? { left: 0, top: 0, width: '100%', height: '100%' }
            : { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` },
          'data-minimized': minimized === true,
          'data-maximized': maximized === true,
          tabIndex: -1,
          role: 'dialog',
          'aria-label': `${t('openFloat')}: ${heading}`,
          'data-mode': mode,
          onPointerDown: (event) => event.stopPropagation(),
        },
        h(
          'div',
          {
            className: 'mm-floatHead',
            onPointerDown: beginDrag,
            onPointerMove: moveDrag,
            onPointerUp: endDrag,
            onPointerCancel: endDrag,
          },
          h('span', { className: 'mm-dot', 'data-running': node?.running === true }),
          h('span', { className: 'mm-floatTitle', title: heading }, heading),
          child
            ? h('span', { className: 'mm-badge', 'data-kind': brief === true ? 'degraded' : 'current' },
                brief === true ? t('briefBranch') : t('childDraft'))
            : null,
          h(
            'div',
            { className: 'mm-floatTools' },
            !child
              ? h('button', {
                  type: 'button',
                  className: 'mm-floatTool',
                  title: t('rename'),
                  onClick: onRename,
                }, '✎')
              : null,
            !child && node?.blank !== true
              ? h('button', {
                  type: 'button',
                  className: 'mm-floatTool',
                  title: t('newChild'),
                  onClick: onNewChild,
                }, '＋')
              : null,
            h('button', {
              type: 'button',
              className: 'mm-floatTool',
              title: t('turnsTitle'),
              onClick: onTurns,
            }, '☰'),
            h('button', {
              type: 'button',
              className: 'mm-floatTool',
              title: t('deleteNode'),
              onClick: onDelete,
            }, '🗑'),
            h('button', {
              type: 'button',
              className: 'mm-floatTool',
              title: minimized === true ? t('floatRestore') : t('floatMinimize'),
              onClick: minimized === true ? onRestore : onMinimize,
            }, minimized === true ? '▢' : '−'),
            h('button', {
              type: 'button',
              className: 'mm-floatTool',
              'data-active': maximized === true,
              title: maximized === true ? t('floatRestoreSize') : t('floatMaximize'),
              'aria-label': maximized === true ? t('floatRestoreSize') : t('floatMaximize'),
              onClick: maximized === true ? onRestoreSize : onMaximize,
            }, maximized === true ? '❐' : '⛶'),
            h('button', { type: 'button', className: 'mm-floatTool', title: t('floatFull'), onClick: onFull }, '↗'),
            h('button', { type: 'button', className: 'mm-floatTool', title: t('floatClose'), onClick: onClose }, '×'),
          ),
        ),
        h('div', { className: 'mm-floatBody' }, h('div', { className: 'mm-floatChat' }, content)),
        resizeHandles,
      )
    }

    function RenameDialog({ target, t, onCancel, onRename }) {
      const [title, setTitle] = useState(target.title ?? '')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(undefined)
      const submit = async () => {
        const text = title.trim()
        if (text === '') {
          setError(t('renameRequired'))
          return
        }
        setBusy(true)
        setError(undefined)
        try {
          await onRename(target.id, text)
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : String(reason))
          setBusy(false)
        }
      }
      return h(
        'div',
        {
          className: 'mm-overlay',
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget && !busy) onCancel()
          },
        },
        h(
          'div',
          { className: 'mm-modal mm-rename', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('rename') },
          h('h2', { className: 'mm-modalTitle' }, t('renameTitle')),
          h('p', { className: 'mm-modalText' }, t('renameHint')),
          h('input', {
            className: 'mm-input mm-renameInput',
            autoFocus: true,
            value: title,
            maxLength: 120,
            placeholder: t('renamePlaceholder'),
            onChange: (event) => setTitle(event.target.value),
            onKeyDown: (event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                void submit()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                if (!busy) onCancel()
              }
            },
          }),
          error !== undefined ? h('div', { className: 'mm-error', style: { margin: 0 } }, error) : null,
          h(
            'div',
            { className: 'mm-modalFoot' },
            h('button', { type: 'button', className: 'mm-btn', disabled: busy, onClick: onCancel }, t('cancel')),
            h('button', { type: 'button', className: 'mm-btn primary', disabled: busy, onClick: () => void submit() },
              busy ? t('saving') : t('save')),
          ),
        ),
      )
    }

    /** Mouse-driven destination picker for "carry conclusion to…". Every
     * topic is a button; the source topic is omitted by the caller. The direct
     * parent gets a pinned row above the tree-ordered list. */
    function BridgeDialog({ sourceLabel, targets, t, onPick, onCancel }) {
      const parentTarget = targets.find((target) => target.isParent === true)
      const otherTargets = targets.filter((target) => target.isParent !== true)
      const targetRow = (target, pinned = false) => h(
        'button',
        {
          key: target.id,
          type: 'button',
          className: 'mm-bridgeOption',
          'data-parent': pinned,
          title: target.summary !== '' ? target.summary : target.title,
          onClick: () => onPick(target.id),
        },
        h(
          'span',
          { className: 'mm-bridgeOptionMain' },
          h('span', {
            className: 'mm-bridgeOptionTitle',
            style: { paddingLeft: pinned ? '0' : `${Math.min(target.depth, 8) * 14}px` },
          }, target.title),
          target.summary !== ''
            ? h('span', { className: 'mm-bridgeOptionSub' }, target.summary)
            : null,
        ),
        h(
          'span',
          { className: 'mm-bridgeOptionTags' },
          pinned ? h('span', { className: 'mm-badge', 'data-kind': 'parent' }, t('parent')) : null,
          target.isRoot === true ? h('span', { className: 'mm-badge' }, t('root')) : null,
          target.isCurrent === true ? h('span', { className: 'mm-badge', 'data-kind': 'current' }, t('current')) : null,
        ),
      )
      return h(
        'div',
        {
          className: 'mm-overlay',
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) onCancel()
          },
        },
        h(
          'div',
          { className: 'mm-modal mm-bridge', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('bridgeTitle') },
          h('h2', { className: 'mm-modalTitle' }, t('bridgeTitle')),
          h('p', { className: 'mm-modalText' }, t('bridgeSource', { name: sourceLabel })),
          h('p', { className: 'mm-modalText' }, t('bridgeHint')),
          targets.length === 0
            ? h('p', { className: 'mm-modalText' }, t('bridgeEmpty'))
            : h(
                'div',
                { className: 'mm-bridgeList' },
                parentTarget !== undefined ? targetRow(parentTarget, true) : null,
                parentTarget !== undefined && otherTargets.length > 0
                  ? h('div', { className: 'mm-bridgeSep', role: 'presentation' })
                  : null,
                otherTargets.map((target) => targetRow(target)),
              ),
          h(
            'div',
            { className: 'mm-modalFoot' },
            h('button', { type: 'button', className: 'mm-btn', onClick: onCancel }, t('cancel')),
          ),
        ),
      )
    }

    /* The sidebar entry selects the keyed `mindmap` panel; that entry only
     * redirects to the map surface mounted at the default `conversation` key,
     * so `layout.panelInfo.activePanelId` stays null and the native right
     * sidebar (which is only mounted while no global panel is active) keeps
     * working. */
    function MapRedirect() {
      React.useEffect(() => {
        MODE.showMap?.()
      }, [])
      return null
    }

    function App({ t: providedT, SessionProvider, renderFactorySlot }) {
      const t = typeof providedT === 'function' ? providedT : FALLBACK_T
      const ctx = REACT_CTX
      const rightSidebar = ctx.get?.('sidebarRight')
      const list = useSessionList(ctx)
      /* Bumped when the plugin records/forgets a fork parent; the map reads
       * that memory through memoized trees, so it needs a render trigger. */
      const [forkRevision, setForkRevision] = useState(0)
      React.useEffect(() => subscribeForkParents(() => setForkRevision((value) => value + 1)), [])
      const [selectedId, setSelectedId] = useState(undefined)
      const [rootOverride, setRootOverride] = useState(undefined)
      const [summaries, setSummaries] = useState({})
      const [pending, setPending] = useState({})
      const [collapsed, setCollapsed] = useState(() => new Set())
      const [showSubagents, setShowSubagents] = useState(false)
      const [toast, setToast] = useState(undefined)
      const [renameTarget, setRenameTarget] = useState(undefined)
      const [bridgeSourceId, setBridgeSourceId] = useState(undefined)
      const [fetchError, setFetchError] = useState(false)
      const [hostConfig, setHostConfig] = useState({ autoSummarize: true, available: true })
      const [view, setView] = useState({ x: 20, y: 20, k: 1 })
      const [clickFocus, setClickFocus] = useState(0)
      const [float, setFloat] = useState(() => {
        const saved = readFloatState()
        return {
          open: saved?.open === true,
          minimized: readFloatMinimized(),
          sessionId: saved?.sessionId,
          mode: saved?.mode ?? 'chat',
          parentId: saved?.parentId,
          brief: saved?.brief ?? false,
          maximized: saved?.maximized === true,
          startedAt: saved?.startedAt ?? 0,
        }
      })
      const [mapHome, setMapHomeState] = useState(() => MODE.mapHome)
      const [archivedIds, setArchivedIds] = useState(() => {
        const snapshot = ctx.uiWorkspace?.workspaces?.list?.getSnapshot?.()
        return new Set(snapshot?.archivedSessionIds ?? [])
      })
      const [deleteTarget, setDeleteTarget] = useState(undefined)
      const [deleting, setDeleting] = useState(false)
      const [turnsTarget, setTurnsTarget] = useState(undefined)
      const [turns, setTurns] = useState([])
      const [turnsLoading, setTurnsLoading] = useState(false)
      const [turnsError, setTurnsError] = useState(undefined)
      const [turnConfirm, setTurnConfirm] = useState(undefined)
      const [rewinding, setRewinding] = useState(false)
      const [exporting, setExporting] = useState(false)
      const [geometry, setGeometry] = useState(loadGeometry)
      const canvasRef = React.useRef(null)
      const rootRef = React.useRef(null)
      const dragRef = React.useRef(undefined)
      const pressRef = React.useRef(undefined)
      const animationRef = React.useRef(undefined)
      const fittedRef = React.useRef(false)
      const lastNodePointerRef = React.useRef(undefined)
      const suppressClickRef = React.useRef(false)
      const pointerRef = React.useRef({ x: undefined, y: undefined })
      const pendingClickRef = React.useRef(undefined)
      const statsRequestedRef = React.useRef(new Set())
      const summariesRequestedRef = React.useRef(new Set())
      const requestedRef = React.useRef(new Set())
      const titlePersistRef = React.useRef(new Set())
      const savedTitlesRef = React.useRef((() => {
        const stored = readStorage(SAVED_TITLES_KEY)
        return stored !== null && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
      })())
      const pendingRef = React.useRef(new Set())
      const viewRef = React.useRef(view)
      viewRef.current = view
      const toastTimer = React.useRef(undefined)
      const pendingCenterRef = React.useRef(undefined)
      const lastCurrentRef = React.useRef(undefined)
      const lastDraftRef = React.useRef('')
      const settlingRef = React.useRef(undefined)
      const settleChildRef = React.useRef(undefined)
      const actionRef = React.useRef({})
      const nodeActions = React.useMemo(() => ({
        onSelect: (id) => actionRef.current.focusNode?.(id),
        onOpen: (id) => { void actionRef.current.openFull?.(id) },
        onFloat: (id) => { void actionRef.current.showChat?.(id) },
        onBranch: (id) => { void actionRef.current.startChild?.(id) },
        onRename: (id) => actionRef.current.openRename?.(id),
        onDelete: (id) => actionRef.current.requestDelete?.(id),
        onToggle: (id) => actionRef.current.toggle?.(id),
      }), [])

      const cancelViewAnimation = React.useCallback(() => {
        const animation = animationRef.current
        if (animation === undefined) return
        animationRef.current = undefined
        rafCancel(animation)
      }, [])

      const animateViewTo = React.useCallback((target, duration = VIEW_TRANSITION_MS) => {
        if (canvasRef.current === null || target === undefined) return
        cancelViewAnimation()
        const start = viewRef.current
        if (Math.abs(target.x - start.x) < 0.5 && Math.abs(target.y - start.y) < 0.5
          && Math.abs(target.k - start.k) < 0.001) {
          viewRef.current = target
          setView(target)
          return
        }
        const startAt = clockNow()
        const step = () => {
          const progress = Math.min(1, Math.max(0, (clockNow() - startAt) / duration))
          if (progress >= 1) {
            animationRef.current = undefined
            viewRef.current = target
            setView(target)
            return
          }
          const eased = 1 - Math.pow(1 - progress, 3)
          const next = {
            x: start.x + (target.x - start.x) * eased,
            y: start.y + (target.y - start.y) * eased,
            k: start.k + (target.k - start.k) * eased,
          }
          viewRef.current = next
          setView(next)
          animationRef.current = rafSchedule(step)
        }
        animationRef.current = rafSchedule(step)
      }, [cancelViewAnimation])

      React.useEffect(() => () => cancelViewAnimation(), [cancelViewAnimation])

      const notify = React.useCallback((text) => {
        setToast(text)
        clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setToast(undefined), 3200)
      }, [])

      const formatTurnTime = (at) => {
        if (typeof at !== 'number' || !Number.isFinite(at)) return ''
        try {
          return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        } catch {
          return ''
        }
      }

      React.useEffect(() => {
        writeStorage(FLOAT_STATE_KEY, {
          open: float.open,
          sessionId: float.sessionId,
          mode: float.mode,
          parentId: float.parentId,
          brief: float.brief,
          maximized: float.maximized === true,
          startedAt: float.startedAt,
        })
      }, [float.open, float.sessionId, float.mode, float.parentId, float.brief, float.maximized, float.startedAt])

      /* A persisted child draft still knows its parent; carry that fact into
       * the sidebar fork memory after a reload. */
      React.useEffect(() => {
        if (float.mode === 'child' && float.sessionId !== undefined && float.parentId !== undefined) {
          rememberForkParent(float.sessionId, float.parentId)
        }
      }, [float.mode, float.sessionId, float.parentId])

      /* Selecting another topic in the left sidebar loads a different map.
       * That is the one exception to "only the user toggles the float": the
       * conversation from the previous topic must not cover the map that was
       * just opened. Map-originated opens set the float first, so their
       * functional update runs before this one and the target matches. */
      React.useEffect(() => {
        MODE.onSessionSelect = (id) => {
          setBridgeSourceId(undefined)
          setFloat((previous) => (
            previous.open && previous.sessionId !== id
              ? { ...previous, open: false, maximized: false }
              : previous
          ))
        }
        return () => {
          MODE.onSessionSelect = undefined
        }
      }, [])

      React.useEffect(() => {
        const list = ctx.uiWorkspace?.workspaces?.list
        if (typeof list?.subscribe !== 'function') return undefined
        const refresh = () => {
          const snapshot = list.getSnapshot()
          setArchivedIds(new Set(snapshot?.archivedSessionIds ?? []))
        }
        refresh()
        return list.subscribe(refresh)
      }, [ctx])

      /* A blank fork is a draft branch: it stays off the canvas until its
       * first message. Blank roots (a fresh Session) still render. */
      const mapList = React.useMemo(() => {
        const draftId = float.mode === 'child' ? float.sessionId : undefined
        const activeChatId = float.mode === 'chat' ? float.sessionId : undefined
        const selected = selectedSessionIdFromStorage()
        const ids = (list.ids ?? Object.keys(list.byId ?? {})).filter((id) => {
          const node = list.byId?.[id]
          if (node === undefined) return false
          if (archivedIds.has(id)) return false
          return !isHiddenDraft(node, id, draftId, activeChatId, selected)
        })
        if (ids.length === (list.ids ?? []).length) return list
        return { ...list, ids }
      }, [list, float.mode, float.sessionId, archivedIds, forkRevision])

      const currentId = React.useMemo(() => {
        const selected = selectedSessionIdFromStorage()
        if (selected !== undefined) {
          const ids = mapList.ids ?? Object.keys(mapList.byId ?? {})
          if (ids.includes(selected)) return selected
        }
        for (const node of Object.values(mapList.byId ?? {})) {
          if ((node.retainedBy?.mainView ?? 0) > 0) return node.id
        }
        return undefined
      }, [mapList])

      const forest = React.useMemo(() => buildForest(mapList, showSubagents), [mapList, showSubagents, forkRevision])

      const rootTree = React.useMemo(() => {
        if (rootOverride !== undefined) {
          const picked = forest.roots.find((root) => root.id === rootOverride)
          if (picked !== undefined) return picked
        }
        for (const candidate of [selectedId, currentId]) {
          if (candidate === undefined) continue
          const found = forest.roots.find((root) => containsId(root, candidate))
          if (found !== undefined) return found
        }
        return forest.roots[0]
      }, [forest, rootOverride, selectedId, currentId])

      const layout = React.useMemo(() => layoutTree(rootTree, collapsed), [rootTree, collapsed])
      const itemById = React.useMemo(() => new Map(layout.items.map((item) => [item.id, item])), [layout])
      const treeIdsRef = React.useRef([])
      /* Keep the id array identity while the visible membership is unchanged.
       * A metadata-only list update recreates the tree objects, but should not
       * re-trigger the summary and projection effects. */
      const treeIds = React.useMemo(() => {
        const previous = treeIdsRef.current
        if (previous.length === layout.items.length
          && layout.items.every((item, index) => item.id === previous[index])) return previous
        const next = layout.items.map((item) => item.id)
        treeIdsRef.current = next
        return next
      }, [layout])
      const selected = selectedId === undefined ? undefined : itemById.get(selectedId)
      const rootId = rootTree?.id
      const topicOptions = React.useMemo(() => collectTopicOptions(rootTree, summaries), [rootTree, summaries])
      const bridgeSource = bridgeSourceId === undefined
        ? undefined
        : topicOptions.find((target) => target.id === bridgeSourceId)
      const bridgeTargets = bridgeSource === undefined
        ? []
        : topicOptions
            .filter((target) => target.id !== bridgeSource.id)
            .map((target) => ({
              ...target,
              isParent: target.id === bridgeSource.parentId,
              isRoot: target.parentId === undefined,
              isCurrent: target.id === currentId,
            }))

      /* A picker belongs to one map root. Switching maps, deleting the source,
       * or collapsing it out of the current tree closes it rather than leaving
       * a stale target list over a different map. */
      React.useEffect(() => {
        if (bridgeSourceId === undefined) return
        if (!topicOptions.some((target) => target.id === bridgeSourceId)) setBridgeSourceId(undefined)
      }, [bridgeSourceId, topicOptions])
      React.useEffect(() => {
        setBridgeSourceId(undefined)
      }, [rootId])

      const centerOnItem = React.useCallback((item) => {
        const canvas = canvasRef.current
        if (canvas === null || item === undefined) return
        const rect = canvas.getBoundingClientRect()
        if (rect.width < 40 || rect.height < 40) return
        cancelViewAnimation()
        const next = centerItemView(item, rect, Math.max(0.65, viewRef.current.k))
        viewRef.current = next
        setView(next)
      }, [cancelViewAnimation])

      /* A session selected in the left sidebar roots the map at its topic and focuses its node. */
      React.useEffect(() => {
        if (currentId === undefined || currentId === lastCurrentRef.current) return
        lastCurrentRef.current = currentId
        setSelectedId(currentId)
        setRootOverride(undefined)
        pendingCenterRef.current = currentId
      }, [currentId])

      /* health + cached summaries */
      React.useEffect(() => {
        let alive = true
        loadHealth()
          .then((value) => {
            if (!alive || value.ok !== true) return
            setHostConfig({ autoSummarize: value.autoSummarize !== false, available: true })
          })
          .catch(() => {
            if (alive) setHostConfig({ autoSummarize: false, available: false })
          })
        return () => {
          alive = false
        }
      }, [])

      const requestSummary = React.useCallback(async (node, force) => {
        if (node === undefined) return undefined
        if (pendingRef.current.has(node.id)) return undefined
        const key = `${node.id}:${node.updatedAt}`
        if (force !== true && requestedRef.current.has(key)) return undefined
        requestedRef.current.add(key)
        pendingRef.current.add(node.id)
        setPending((previous) => ({ ...previous, [node.id]: true }))
        try {
          const value = await api('summarize', { sessionId: node.id, force: force === true })
          if (value.summary !== null && value.summary !== undefined) {
            setSummaries((previous) => ({ ...previous, [node.id]: value.summary }))
            return value.summary
          }
        } catch (error) {
          notify(`${t('summaryFailed')}: ${error.message}`)
        } finally {
          pendingRef.current.delete(node.id)
          setPending((previous) => {
            const next = { ...previous }
            delete next[node.id]
            return next
          })
        }
        return undefined
      }, [notify, t])

      /* The Host freezes the model topic on the first summary. Save that one
       * title into the Session so the left sidebar, card and float agree. The
       * ref is keyed by session id: once a title is saved, a later user rename
       * must never be overwritten by the stale summary record. */
      const persistAutoTitle = React.useCallback(async (node, summary) => {
        const title = autoTitleToPersist(node, summary)
        if (title === undefined) return
        if (savedTitlesRef.current[node.id] === title) return
        if (titlePersistRef.current.has(node.id)) return
        titlePersistRef.current.add(node.id)
        try {
          await renameSession(ctx, node.id, title)
          savedTitlesRef.current[node.id] = title
          writeStorage(SAVED_TITLES_KEY, savedTitlesRef.current)
        } catch (error) {
          titlePersistRef.current.delete(node.id)
          console.warn('[mindmap] could not save the auto title:', error)
        }
      }, [ctx])

      React.useEffect(() => {
        let alive = true
        void (async () => {
          // Save titles sequentially: opening a map can expose many cached
          // summaries at once, and each write may load a cold Session. Use
          // topicOptions rather than layout.items so collapsed branches are
          // saved too.
          for (const option of topicOptions) {
            if (!alive) return
            const node = list.byId?.[option.id]
            const summary = summaries[option.id]
            if (node === undefined || summary === undefined) continue
            const title = autoTitleToPersist(node, summary)
            if (title === undefined) continue
            if (savedTitlesRef.current[node.id] === title || titlePersistRef.current.has(node.id)) continue
            await persistAutoTitle(node, summary)
          }
        })()
        return () => {
          alive = false
        }
        // A metadata-only list update must not re-walk every topic. Re-running
        // when summaries or the visible tree changes is enough to save titles.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [summaries, treeIds, rootId, persistAutoTitle])

      /* cached summaries for the current tree */
      React.useEffect(() => {
        if (rootId === undefined || treeIds.length === 0) return
        const ids = treeIds.filter((id) => !summariesRequestedRef.current.has(id))
        if (ids.length === 0) return
        for (const id of ids) summariesRequestedRef.current.add(id)
        api('summaries', { ids }).then((value) => {
          const updates = value.summaries ?? {}
          setSummaries((previous) => {
            let next = previous
            for (const [id, summary] of Object.entries(updates)) {
              if (previous[id] === summary) continue
              if (next === previous) next = { ...previous }
              next[id] = summary
            }
            return next
          })
        }).catch(() => {
          for (const id of ids) summariesRequestedRef.current.delete(id)
          setFetchError(true)
        })
      }, [rootId, treeIds])

      /* DSH 0.3 keeps sessionStats out of list summaries. Ask for the full
       * projection baseline of visible nodes once so turn/step counts stay. */
      React.useEffect(() => {
        const sessions = ctx.sessions
        if (typeof sessions?.refreshProjections !== 'function') return
        for (const id of treeIds) {
          const node = list.byId?.[id]
          if (node?.projectionValues?.sessionStats !== undefined) continue
          if (statsRequestedRef.current.has(id)) continue
          statsRequestedRef.current.add(id)
          try {
            const result = sessions.refreshProjections(id)
            if (result !== undefined && typeof result.catch === 'function') result.catch(() => {})
          } catch {
            // Optional figures: a failed read must never break the map.
          }
        }
        // treeIds is structurally stable; reading the latest list when the
        // visible membership changes avoids re-scanning on every projection
        // response (which previously made this effect quadratic).
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [treeIds, ctx])

      /* auto-summary: idle, non-blank topics of this tree, one small batch */
      React.useEffect(() => {
        if (hostConfig.autoSummarize !== true) return
        const timer = setTimeout(() => {
          const now = Date.now()
          const candidates = layout.items
            .map((item) => item.node)
            .filter((node) => {
              if (node.blank === true || node.running === true) return false
              const turns = countTurns(node)
              if (turns === undefined || turns < 1) return false
              if (typeof node.updatedAt === 'number' && now - node.updatedAt < 12_000) return false
              if (typeof node.updatedAt === 'number' && now - node.updatedAt > 30 * 86_400_000) return false
              const cached = summaries[node.id]
              // Degraded entries carry no summary; retry them once per page
              // even though their cache timestamp is newer than the session.
              if (cached !== undefined && cached.at >= node.updatedAt && cached.degraded !== true) return false
              return true
            })
          for (const node of candidates.slice(0, 3)) void requestSummary(node, false)
        }, 1400)
        return () => clearTimeout(timer)
      }, [layout, summaries, hostConfig.autoSummarize, requestSummary])

      /* fit on root change */
      React.useEffect(() => {
        if (pendingCenterRef.current !== undefined) return
        const canvas = canvasRef.current
        if (canvas === null || layout.items.length === 0) return
        const rect = canvas.getBoundingClientRect()
        if (rect.width < 40 || rect.height < 40) return
        cancelViewAnimation()
        fittedRef.current = true
        const next = fitView(rect, layout)
        viewRef.current = next
        setView(next)
        // eslint-disable-next-line react-hooks/exhaustive-deps -- refit only when the root changes
      }, [rootId])

      /* Center the node chosen from the left sidebar after its tree/layout exists. */
      React.useEffect(() => {
        const id = pendingCenterRef.current
        if (id === undefined) return
        const item = layout.items.find((candidate) => candidate.id === id)
        if (item === undefined) return
        pendingCenterRef.current = undefined
        centerOnItem(item)
      }, [layout, centerOnItem])

      /* A node clicked on the map centers itself. Right after a fit it also
       * returns to the default scale; after a manual wheel/key zoom it keeps
       * the user's current scale. The drawer mounts before this effect runs,
       * so the center is computed against the post-drawer canvas width. */
      React.useEffect(() => {
        if (clickFocus === 0) return
        const id = pendingClickRef.current
        if (id === undefined) return
        pendingClickRef.current = undefined
        const item = layout.items.find((candidate) => candidate.id === id)
        if (item === undefined) return
        const canvas = canvasRef.current
        if (canvas === null) return
        const rect = canvas.getBoundingClientRect()
        if (rect.width < 40 || rect.height < 40) return
        const k = fittedRef.current ? DEFAULT_SCALE : viewRef.current.k
        fittedRef.current = false
        animateViewTo(centerItemView(item, rect, k))
      }, [clickFocus, layout, animateViewTo])

      /* wheel zoom (non-passive listener so ctrl+wheel does not zoom the page) */
      React.useEffect(() => {
        const canvas = canvasRef.current
        if (canvas === null) return undefined
        const onWheel = (event) => {
          const rect = canvas.getBoundingClientRect()
          const pointerX = event.clientX - rect.left
          const pointerY = event.clientY - rect.top
          if (event.ctrlKey || event.metaKey) {
            event.preventDefault()
            cancelViewAnimation()
            fittedRef.current = false
            const next = zoomViewAt(
              viewRef.current,
              Math.exp(-event.deltaY * 0.0018),
              { x: pointerX, y: pointerY },
            )
            viewRef.current = next
            setView(next)
          } else {
            event.preventDefault()
            cancelViewAnimation()
            const next = {
              ...viewRef.current,
              x: viewRef.current.x - event.deltaX,
              y: viewRef.current.y - event.deltaY,
            }
            viewRef.current = next
            setView(next)
          }
        }
        canvas.addEventListener('wheel', onWheel, { passive: false })
        return () => canvas.removeEventListener('wheel', onWheel)
      }, [cancelViewAnimation])

      /* keyboard */
      React.useEffect(() => {
        const onKey = (event) => {
          if ((event.ctrlKey || event.metaKey) && event.shiftKey && (event.key === 'M' || event.key === 'm')) {
            event.preventDefault()
            if (float.open) hideFloat()
            else if (selectedId !== undefined) void toggleFloat()
            return
          }
          if (event.key !== 'Escape') return
          if (bridgeSourceId !== undefined) {
            setBridgeSourceId(undefined)
            return
          }
          const target = event.target
          const insideFloat = target !== null && typeof target.closest === 'function' && target.closest('.mm-float') !== null
          if (float.open && !insideFloat) {
            hideFloat()
            return
          }
          if (selectedId !== undefined) setSelectedId(undefined)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [selectedId, float.open, bridgeSourceId])

      /* Keep the latest pointer position so keyboard zoom is centered there. */
      React.useEffect(() => {
        const onPointerMove = (event) => {
          pointerRef.current = { x: event.clientX, y: event.clientY }
        }
        window.addEventListener('pointermove', onPointerMove, { passive: true })
        return () => window.removeEventListener('pointermove', onPointerMove)
      }, [])

      const zoomAt = React.useCallback((factor, point) => {
        cancelViewAnimation()
        fittedRef.current = false
        const next = zoomViewAt(viewRef.current, factor, point)
        viewRef.current = next
        setView(next)
      }, [cancelViewAnimation])

      /* `+` / `-` zoom one step around the mouse position. */
      React.useEffect(() => {
        const onKey = (event) => {
          if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
          let factor
          if (event.key === '+' || event.key === '=' || event.code === 'NumpadAdd') factor = ZOOM_IN_FACTOR
          else if (event.key === '-' || event.key === '_' || event.code === 'NumpadSubtract') factor = ZOOM_OUT_FACTOR
          else return
          const target = event.target
          if (target !== null && typeof target.closest === 'function'
            && target.closest('input, textarea, select, [contenteditable="true"], [role="textbox"], .mm-float, .mm-modal, .mm-overlay') !== null) return
          const canvas = canvasRef.current
          if (canvas === null) return
          const rect = canvas.getBoundingClientRect()
          if (rect.width < 40 || rect.height < 40) return
          let point = { x: rect.width / 2, y: rect.height / 2 }
          const pointer = pointerRef.current
          if (typeof pointer.x === 'number' && typeof pointer.y === 'number') {
            const x = pointer.x - rect.left
            const y = pointer.y - rect.top
            if (x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) point = { x, y }
          }
          event.preventDefault()
          zoomAt(factor, point)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [zoomAt])

      const fit = React.useCallback((animated = true) => {
        const canvas = canvasRef.current
        if (canvas === null || layout.items.length === 0) return
        const rect = canvas.getBoundingClientRect()
        if (rect.width < 40 || rect.height < 40) return
        const target = fitView(rect, layout)
        fittedRef.current = true
        if (animated === true) {
          animateViewTo(target)
        } else {
          cancelViewAnimation()
          viewRef.current = target
          setView(target)
        }
      }, [layout, animateViewTo, cancelViewAnimation])

      const zoom = (factor) => {
        const canvas = canvasRef.current
        if (canvas === null) return
        const rect = canvas.getBoundingClientRect()
        zoomAt(factor, { x: rect.width / 2, y: rect.height / 2 })
      }

      const exportImage = async () => {
        if (exporting || rootTree === undefined || layout.items.length === 0) return
        setExporting(true)
        try {
          const scene = buildExportScene(rootTree, summaries, { t, currentId, pending })
          const theme = readExportTheme(rootRef.current)
          const { canvas } = renderExportCanvas(scene, theme)
          const blob = await canvasToPngBlob(canvas)
          const name = titleOf(rootTree.node, summaries[rootTree.id])
          saveBlob(blob, exportFileName(name))
          notify(t('exported'))
        } catch (error) {
          console.warn('[mindmap] could not export the image:', error)
          notify(`${t('exportFailed')}: ${error instanceof Error ? error.message : String(error)}`)
        } finally {
          setExporting(false)
        }
      }

      const toggle = (id) => {
        setCollapsed((previous) => {
          const next = new Set(previous)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        })
      }

      const archiveDraft = () => {
        const id = float.sessionId
        if (float.mode !== 'child' || id === undefined) return
        const node = list.byId?.[id]
        const startedAt = float.startedAt ?? 0
        const untouched = node === undefined
          || (node.running !== true
            && (node.blank === true
              || (typeof node.updatedAt === 'number' && node.updatedAt <= startedAt)))
        if (!untouched) return
        try {
          const result = ctx.uiWorkspace?.archiveSession?.(id)
          if (result !== undefined && typeof result.catch === 'function') result.catch(() => {})
          forgetForkParent(id)
        } catch {
          // A draft that cannot be archived stays hidden until the next workspace refresh.
        }
      }

      const resetFloat = () => {
        setTurnsTarget(undefined)
        setTurnConfirm(undefined)
        setFloat({
          open: false,
          minimized: false,
          sessionId: undefined,
          mode: 'chat',
          parentId: undefined,
          brief: false,
          maximized: false,
          startedAt: 0,
        })
      }

      const closeFloat = () => {
        archiveDraft()
        resetFloat()
      }

      /* Ask before removing a node. The same confirmation serves the card 🗑
       * and the floating window's 🗑. Removal is DSH's archive: the session
       * leaves the sidebar and the map, but its log stays recoverable. */
      const requestDelete = (id) => {
        if (id === undefined || id === null) return
        const node = itemById.get(id)?.node ?? list.byId?.[id]
        setDeleteTarget({ id, title: titleOf(node ?? { id }, summaries[id]) })
      }

      const confirmDelete = async () => {
        if (deleteTarget === undefined || deleting) return
        setDeleting(true)
        try {
          await ctx.uiWorkspace.archiveSession(deleteTarget.id, { stopActivity: true })
          forgetForkParent(deleteTarget.id)
          if (float.sessionId === deleteTarget.id) resetFloat()
          if (selectedId === deleteTarget.id) setSelectedId(undefined)
          if (rootOverride === deleteTarget.id) setRootOverride(undefined)
          notify(t('deleted'))
          setDeleteTarget(undefined)
        } catch (error) {
          notify(`${t('deleteFailed')}: ${error instanceof Error ? error.message : String(error)}`)
        } finally {
          setDeleting(false)
        }
      }

      const hideFloat = () => {
        setFloat((previous) => ({ ...previous, open: false }))
      }

      const setFloatMinimized = (minimized) => {
        setFloat((previous) => {
          const next = { ...previous, minimized }
          writeStorage(FLOAT_KEY, { ...geometry, minimized })
          return next
        })
      }

      const setFloatMaximized = (maximized) => {
        setFloat((previous) => ({
          ...previous,
          maximized,
          minimized: maximized ? false : previous.minimized,
        }))
      }

      const rememberGeometry = (value) => {
        setGeometry(value)
        writeStorage(FLOAT_KEY, { ...value, minimized: float.minimized })
      }

      /* View or continue an existing topic. */
      const showChat = async (id) => {
        if (id === undefined || id === null) return false
        archiveDraft()
        if (float.open && float.mode === 'chat' && float.sessionId === id) {
          if (float.minimized) setFloatMinimized(false)
          return true
        }
        setSelectedId(id)
        setRootOverride(undefined)
        pendingCenterRef.current = id
        setFloat({
          open: true,
          minimized: false,
          sessionId: id,
          mode: 'chat',
          parentId: undefined,
          brief: false,
          maximized: false,
          startedAt: 0,
        })
        let opened = false
        try {
          opened = await openSession(ctx, id)
        } catch (error) {
          console.warn('[mindmap] could not select the session for the float:', error)
        }
        try {
          MODE.ensureMap?.()
        } catch {
          // The map panel can be between registrations during HMR; selection still worked.
        }
        if (!opened) {
          notify(t('openFailed'))
          // Keep the retained float alive: the workspace selection may be
          // temporarily unavailable while a turn is settling.
          return false
        }
        return true
      }

      /* New child: fork eagerly, keep the parent selected, and let the first
       * message turn the blank draft into a visible child node. */
      const startChild = async (parentId, brief = false) => {
        if (parentId === undefined || parentId === null) return false
        archiveDraft()
        let forked
        try {
          forked = await forkChild(ctx, parentId, brief)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          notify(isForkUnavailable(error) ? t('noTurn') : `${t('branchFailed')}: ${message}`)
          return false
        }
        const childId = forked.childId
        const effectiveBrief = forked.brief
        setSelectedId(parentId)
        setRootOverride(undefined)
        pendingCenterRef.current = parentId
        rememberForkParent(childId, parentId)
        setFloat({
          open: true,
          minimized: false,
          sessionId: childId,
          mode: 'child',
          parentId,
          brief: effectiveBrief,
          maximized: false,
          startedAt: Date.now(),
        })
        try {
          MODE.ensureMap?.()
        } catch {
          // Already on the map in the normal path.
        }
        /* Open the draft first (so the map keeps it hidden by draft id), then
         * refresh its authoritative summary/projections; the float fills in
         * the inherited transcript as soon as those land. */
        await refreshForkedChild(ctx, childId)
        return true
      }

      const openTurns = async (sessionId) => {
        setTurnsTarget(sessionId)
        setTurns([])
        setTurnsLoading(true)
        setTurnsError(undefined)
        setTurnConfirm(undefined)
        try {
          // Use the shared helper so the request carries the access token and
          // refreshes it once when the Host restarted (401/403).
          const payload = await api('turns', { sessionId })
          setTurns(Array.isArray(payload.turns) ? payload.turns : [])
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          setTurnsError(/unknown mindmap method\s+["']?turns/i.test(message) ? t('hostStale') : message)
        } finally {
          setTurnsLoading(false)
        }
      }

      const closeTurns = () => {
        if (rewinding) return
        setTurnsTarget(undefined)
        setTurns([])
        setTurnConfirm(undefined)
        setTurnsError(undefined)
      }

      const rewindTo = async (turn) => {
        if (turnsTarget === undefined || rewinding || turn?.rewindAt === undefined) return
        const oldId = turnsTarget
        setRewinding(true)
        try {
          const childId = await ctx.sessions.fork({ sessionId: oldId, atSeq: turn.rewindAt })
          await refreshForkedChild(ctx, childId)
          const oldParentId = parentIdOf(list.byId?.[oldId] ?? { id: oldId })
          if (typeof oldParentId === 'string') rememberForkParent(childId, oldParentId)
          const oldTitle = titleOf(list.byId?.[oldId] ?? { id: oldId }, summaries[oldId])
          try {
            const title = `${oldTitle} · 回退`
            await renameSession(ctx, childId, title.length > 64 ? `${title.slice(0, 63)}…` : title)
          } catch {
            // A fork is still usable with the inherited title.
          }
          try {
            await ctx.uiWorkspace.archiveSession(oldId, { stopActivity: true })
            forgetForkParent(oldId)
          } catch (error) {
            notify(`${t('rewindArchiveFailed')}: ${error instanceof Error ? error.message : String(error)}`)
          }
          setTurnsTarget(undefined)
          setTurns([])
          setTurnConfirm(undefined)
          await showChat(childId)
          notify(t('rewound'))
        } catch (error) {
          notify(`${t('rewindFailed')}: ${error instanceof Error ? error.message : String(error)}`)
        } finally {
          setRewinding(false)
        }
      }

      const toggleFloat = async () => {
        if (float.open) {
          hideFloat()
          return
        }
        if (float.sessionId !== undefined) {
          const node = list.byId?.[float.sessionId]
          if (float.mode === 'chat') {
            if (selectedId !== undefined && selectedId !== float.sessionId) {
              await showChat(selectedId)
              return
            }
            setFloat((previous) => ({ ...previous, open: true, minimized: false }))
            return
          }
          if (node?.blank !== false) {
            if (float.parentId === selectedId) {
              setFloat((previous) => ({ ...previous, open: true, minimized: false }))
              return
            }
            await startChild(selectedId)
            return
          }
          await showChat(float.sessionId)
          return
        }
        if (selectedId !== undefined) await startChild(selectedId)
      }

      /* Remember the question while it is still in the draft box; the title
       * is applied when the first message turns the draft into a node. */
      React.useEffect(() => {
        lastDraftRef.current = ''
        if (!float.open || float.mode !== 'child' || float.sessionId === undefined) return undefined
        let disposed = false
        let unsubscribe
        let timer
        const shellRef = { current: undefined }
        const read = () => {
          if (disposed) return
          const shell = shellRef.current
          if (shell === undefined) return
          const text = draftTextOf(shell)
          if (typeof text === 'string' && text.trim() !== '') lastDraftRef.current = text.trim()
        }
        const attach = () => {
          if (disposed || shellRef.current !== undefined) return
          try {
            const input = ctx.get('conversation')?.input
            const shell = input?.shell?.(float.sessionId)
            if (shell === undefined) return
            shellRef.current = shell
            read()
            const stop = shell.state?.subscribe?.(read)
            if (typeof stop === 'function') unsubscribe = stop
          } catch {
            // The Session binding may still be materializing; retry once on the next task.
            if (timer === undefined) timer = setTimeout(attach, 60)
          }
        }
        attach()
        if (shellRef.current === undefined && timer === undefined) timer = setTimeout(attach, 0)
        return () => {
          disposed = true
          clearTimeout(timer)
          if (typeof unsubscribe === 'function') unsubscribe()
        }
      }, [float.open, float.mode, float.sessionId])

      /* Color the native turn rail inside the float by ancestry level.
       * A turn's level is how many inherited fork seeds precede it. */
      React.useEffect(() => {
        if (!float.open || float.sessionId === undefined) return undefined
        const host = rootRef.current
        if (host === null) return undefined
        let disposed = false
        let observer
        let frame
        let levels
        const raf = typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame
          : (callback) => setTimeout(callback, 16)
        const cancel = typeof cancelAnimationFrame === 'function'
          ? cancelAnimationFrame
          : clearTimeout
        const apply = () => {
          if (disposed || !Array.isArray(levels)) return
          const floatEl = host.querySelector('.mm-float')
          if (floatEl === null) return
          const marks = floatEl.querySelectorAll('nav button[data-index]')
          for (const mark of marks) {
            const index = Number(mark.dataset.index)
            const level = Number.isInteger(index) && index >= 0 ? (levels[index] ?? 0) : 0
            const color = TURN_LEVEL_COLORS[Math.min(level, TURN_LEVEL_COLORS.length - 1)]
            mark.dataset.mmLevel = String(level)
            mark.style.setProperty('--dsw-alias-border-l4', color)
            mark.style.setProperty('--dsw-alias-label-primary', color)
          }
        }
        const schedule = () => {
          if (disposed || frame !== undefined) return
          frame = raf(() => {
            frame = undefined
            apply()
          })
        }
        const observe = () => {
          if (disposed) return
          const floatEl = host.querySelector('.mm-float')
          if (floatEl === null) return
          if (observer !== undefined) observer.disconnect()
          if (typeof MutationObserver !== 'function') {
            schedule()
            return
          }
          observer = new MutationObserver(schedule)
          observer.observe(floatEl, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['data-index'],
          })
          schedule()
        }
        void api('turns', { sessionId: float.sessionId, railOnly: true })
          .then((payload) => {
            if (disposed) return
            levels = Array.isArray(payload.railLevels)
              ? payload.railLevels.map((level) => (Number.isInteger(level) ? level : 0))
              : (Array.isArray(payload.turns) ? payload.turns : [])
                  .map((turn) => (Number.isInteger(turn?.level) ? turn.level : 0))
            observe()
          })
          .catch(() => {
            // Older Host halves have no level data; leave the rail at its native color.
          })
        return () => {
          disposed = true
          if (frame !== undefined) cancel(frame)
          observer?.disconnect()
        }
      }, [float.open, float.sessionId])

      /* Turn a draft into a normal topic without touching the float's open
       * state. Workspace selection is best-effort; a settling turn must not
       * be allowed to close a window the user opened. */
      const settleChild = (childId) => {
        setFloat((previous) => previous.sessionId === childId
          ? { ...previous, mode: 'chat', parentId: undefined, brief: false, startedAt: 0 }
          : previous)
        setSelectedId(childId)
        setRootOverride(undefined)
        pendingCenterRef.current = childId
        try {
          const result = ctx.get('uiWorkspace')?.openSession?.(childId)
          if (result !== undefined && typeof result.catch === 'function') result.catch(() => {})
        } catch {
          // The float already owns a retained reference; selection can catch up later.
        }
        try {
          MODE.ensureMap?.()
        } catch {
          // The map panel may be between registrations during HMR.
        }
        /* The first own turn proves the child is engaged. Pull the updated
         * summary in case the initial fork refresh raced the Host event; the
         * sidebar must not wait for the turn to finish before showing it. */
        void refreshForkedChild(ctx, childId)
      }

      settleChildRef.current = settleChild
      /* The child Session itself is the most reliable "first message was
       * accepted" signal. The list row can be missing or stale for a brand-new
       * fork, which previously left the float in child mode forever and kept
       * the node off the map. */
      const engageChild = React.useCallback((childId) => {
        if (childId === undefined || settlingRef.current === childId) return
        settlingRef.current = childId
        const question = lastDraftRef.current
        void (async () => {
          if (question !== '') {
            try {
              await renameSession(ctx, childId, question.length > 60 ? `${question.slice(0, 59)}…` : question)
            } catch {
              // The map still gets a node; the inherited title is a safe fallback.
            }
          }
          settleChildRef.current?.(childId)
        })().finally(() => {
          if (settlingRef.current === childId) settlingRef.current = undefined
        })
      }, [ctx])

      /* The draft child became a real topic after its first new message. */
      React.useEffect(() => {
        if (float.mode !== 'child' || float.sessionId === undefined) return undefined
        if (settlingRef.current === float.sessionId) return undefined
        const node = list.byId?.[float.sessionId]
        if (node === undefined) return undefined
        const startedAt = float.startedAt ?? 0
        const running = node.running === true
        const advanced = typeof node.updatedAt === 'number' && node.updatedAt > startedAt
        if (!running && !advanced) return undefined
        engageChild(float.sessionId)
        return undefined
      }, [list, float.mode, float.sessionId, float.startedAt, engageChild])

      const openFull = async (id) => {
        closeFloat()
        MODE.bypass = true
        try {
          // Drop the map shadow so the official conversation panel (and its
          // header, including the right-sidebar control) is shown.
          MODE.suspendMap?.()
          let opened = false
          try {
            opened = await openSession(ctx, id)
          } catch (error) {
            console.warn('[mindmap] could not open the full conversation:', error)
          }
          try {
            ctx.layout.selectPanel(null)
          } catch {
            // The floating fallback still offers a working map.
          }
          if (!opened) notify(t('openFailed'))
        } finally {
          setTimeout(() => {
            MODE.bypass = false
          }, 0)
        }
      }

      const applyMapHome = (value) => {
        MODE.mapHome = value
        setMapHomeState(value)
        writeStorage(MAP_HOME_KEY, value)
        if (value) MODE.showMap?.()
        else MODE.suspendMap?.()
      }

      const focusNode = (id) => {
        setSelectedId(id)
        pendingClickRef.current = id
        setClickFocus((value) => value + 1)
        if (!float.open) return
        if (float.mode === 'chat' && float.sessionId !== id) void showChat(id)
        else if (float.mode === 'child' && float.parentId !== id) hideFloat()
      }

      /* The target picker also lists collapsed descendants; expand every
       * ancestor before opening the target so the map can center it. */
      const revealTopic = (id) => {
        const ancestors = []
        let current = topicOptions.find((target) => target.id === id)
        let guard = 0
        while (current?.parentId !== undefined && guard < 128) {
          ancestors.push(current.parentId)
          current = topicOptions.find((target) => target.id === current.parentId)
          guard += 1
        }
        if (ancestors.length === 0) return
        setCollapsed((previous) => {
          const next = new Set(previous)
          let changed = false
          for (const ancestor of ancestors) {
            if (next.delete(ancestor)) changed = true
          }
          return changed ? next : previous
        })
      }

      const bridge = async (sourceId, targetId) => {
        setBridgeSourceId(undefined)
        const summary = summaries[sourceId]
        const conclusion = readableSummary(summary)
        if (conclusion === '') {
          notify(t('carryFailed'))
          return
        }
        const sourceOption = topicOptions.find((target) => target.id === sourceId)
        const targetOption = topicOptions.find((target) => target.id === targetId)
        const sourceLabel = sourceOption?.title
          ?? titleOf(itemById.get(sourceId)?.node ?? { id: sourceId }, summary)
        const targetLabel = targetOption?.title
          ?? titleOf(itemById.get(targetId)?.node ?? list.byId?.[targetId] ?? { id: targetId }, summaries[targetId])
        revealTopic(targetId)
        const opened = await showChat(targetId)
        if (!opened) return
        const text = `【「${sourceLabel}」的结论】${conclusion}`
        const prefilled = await prefillDraft(ctx, targetId, `${text}\n\n`, 'append')
        notify(prefilled
          ? t('carry', { name: sourceLabel, target: targetLabel })
          : t('openFailed'))
      }

      const startBridge = (id) => {
        if (id === undefined || id === null) return
        if (readableSummary(summaries[id]) === '') {
          notify(t('carryFailed'))
          return
        }
        if (topicOptions.length < 2) {
          notify(t('bridgeEmpty'))
          return
        }
        setBridgeSourceId(id)
      }

      const openRename = (id) => {
        if (id === undefined || id === null) return
        const node = itemById.get(id)?.node ?? list.byId?.[id] ?? { id }
        setRenameTarget({ id, title: titleOf(node, summaries[id]) })
      }

      const performRename = async (id, title) => {
        await renameSession(ctx, id, title)
        setRenameTarget(undefined)
        notify(t('renamed'))
      }

      const summarizeAll = async () => {
        if (hostConfig.available !== true) return
        const nodes = layout.items.map((item) => item.node)
        for (const node of nodes) {
          if (node.blank === true) continue
          if (pendingRef.current.has(node.id)) continue
          const cached = summaries[node.id]
          if (cached !== undefined && cached.at >= node.updatedAt && cached.degraded !== true) continue
          await requestSummary(node, cached?.degraded === true)
        }
        notify(t('allFresh'))
      }

      actionRef.current = { focusNode, openFull, showChat, startChild, openRename, requestDelete, toggle }

      const runningCount = React.useMemo(
        () => layout.items.filter((item) => item.node.running === true).length,
        [layout],
      )
      const pendingCount = React.useMemo(
        () => layout.items.filter((item) => pending[item.id] === true).length,
        [layout, pending],
      )

      const turnModal = turnsTarget === undefined ? null : h(
        'div',
        {
          className: 'mm-overlay',
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget) closeTurns()
          },
        },
        h(
          'div',
          { className: 'mm-modal wide', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('turnsTitle') },
          h(
            'div',
            { className: 'mm-turnsHead' },
            h('h2', { className: 'mm-modalTitle' }, t('turnsTitle')),
            h('button', {
              type: 'button',
              className: 'mm-btn icon',
              disabled: rewinding,
              onClick: closeTurns,
            }, '×'),
          ),
          turnConfirm !== undefined
            ? h(
                'div',
                null,
                h('p', { className: 'mm-modalText' }, t('rewindConfirm', { n: turnConfirm.index })),
                h('p', { className: 'mm-modalText' }, t('rewindHint')),
                h(
                  'div',
                  { className: 'mm-modalFoot' },
                  h('button', {
                    type: 'button',
                    className: 'mm-btn',
                    disabled: rewinding,
                    onClick: () => setTurnConfirm(undefined),
                  }, t('cancel')),
                  h('button', {
                    type: 'button',
                    className: 'mm-btn primary',
                    disabled: rewinding,
                    onClick: () => void rewindTo(turnConfirm),
                  }, rewinding ? t('creating') : t('rewindAction')),
                ),
              )
            : h(
                'div',
                null,
                turnsLoading
                  ? h('div', { className: 'mm-emptyLine' }, h('span', { className: 'mm-spin' }), t('summarizing'))
                  : null,
                turnsError !== undefined ? h('div', { className: 'mm-error' }, turnsError) : null,
                !turnsLoading && turnsError === undefined && turns.length === 0
                  ? h('p', { className: 'mm-modalText' }, t('turnsEmpty'))
                  : null,
                h(
                  'div',
                  { className: 'mm-turns' },
                  turns.map((turn) => h(
                    'div',
                    { className: 'mm-turn', key: String(turn.startSeq ?? turn.index) },
                    h(
                      'div',
                      { className: 'mm-turnHead' },
                      h('span', { className: 'mm-turnIndex' }, t('turnN', { n: turn.index })),
                      h('span', { className: 'mm-turnTime' }, formatTurnTime(turn.at)),
                      h('button', {
                        type: 'button',
                        className: 'mm-btn',
                        disabled: turn.rewindAt === undefined,
                        onClick: () => setTurnConfirm(turn),
                      }, t('rewindTitle')),
                    ),
                    h('div', { className: 'mm-turnText' }, turn.user),
                    turn.assistant !== '' ? h('div', { className: 'mm-turnSub' }, turn.assistant) : null,
                  )),
                ),
              ),
        ),
      )

      if (list.phase === 'pending' && forest.roots.length === 0) {
        return h('div', { className: 'mm-root' },
          h('div', { className: 'mm-empty' }, h('span', { className: 'mm-spin', style: { width: '18px', height: '18px' } })))
      }

      if (forest.roots.length === 0) {
        return h(
          'div',
          { className: 'mm-root' },
          h('div', { className: 'mm-head' },
            h('div', { className: 'mm-headMain' },
              h('div', { className: 'mm-headTitle' }, t('title')),
              h('div', { className: 'mm-headSub' }, t('panel'))),
            h('div', { className: 'mm-headActions' },
              h('button', { type: 'button', className: 'mm-btn', onClick: () => setShowSubagents((value) => !value) },
                t('showSubagents')))),
          h('div', { className: 'mm-empty' },
            h(IconMindmap, { size: 34 }),
            h('h2', { className: 'mm-emptyTitle' }, t('emptyTitle')),
            h('p', { className: 'mm-emptyText' }, t('emptyText'))),
        )
      }

      return h(
        'div',
        {
          className: 'mm-root',
          ref: rootRef,
          onPointerDownCapture: (event) => {
            if (event.button !== 0) {
              lastNodePointerRef.current = undefined
              return
            }
            const target = event.target
            const closest = typeof target?.closest === 'function' ? (selector) => target.closest(selector) : () => null
            if (closest('.mm-float, .mm-overlay, .mm-modal') !== null) {
              lastNodePointerRef.current = undefined
              suppressClickRef.current = false
              return
            }
            const interactive = closest('button, a, input, textarea, select, [contenteditable="true"]')
            const last = lastNodePointerRef.current
            const now = Date.now()
            if (interactive === null && last !== undefined && now - last.at <= 500
              && Math.abs(event.clientX - last.x) <= 8 && Math.abs(event.clientY - last.y) <= 8) {
              lastNodePointerRef.current = undefined
              suppressClickRef.current = true
              event.preventDefault()
              event.stopPropagation()
              void showChat(last.id)
              return
            }
            suppressClickRef.current = false
            const node = interactive === null ? closest('.mm-node') : null
            const nodeId = node?.dataset?.nodeId
            lastNodePointerRef.current = typeof nodeId === 'string' && nodeId !== ''
              ? { id: nodeId, at: now, x: event.clientX, y: event.clientY }
              : undefined
          },
          onClickCapture: (event) => {
            if (!suppressClickRef.current) return
            suppressClickRef.current = false
            event.preventDefault()
            event.stopPropagation()
          },
        },
        h(
          'div',
          { className: 'mm-head' },
          h(
            'div',
            { className: 'mm-headMain' },
            h('div', { className: 'mm-headTitle' }, t('title')),
            h('div', { className: 'mm-headSub' },
              t('subtitle', { n: layout.items.length, running: runningCount }),
              pendingCount > 0 ? ` · ${t('summarizingCount', { n: pendingCount })}` : ''),
          ),
          h(
            'div',
            { className: 'mm-headActions' },
            h('button', {
              type: 'button',
              className: 'mm-btn mm-mode',
              'data-active': mapHome,
              title: t('mapHomeHint'),
              onClick: () => applyMapHome(!mapHome),
            }, t('mapHome')),
            h('button', {
              type: 'button',
              className: 'mm-btn mm-mode',
              'data-active': float.open,
              title: t('floatHint'),
              onClick: () => void toggleFloat(),
            }, t('floatToggle')),
            forest.roots.length > 1
              ? h('select', {
                  className: 'mm-select',
                  'aria-label': t('title'),
                  value: rootTree?.id ?? '',
                  onChange: (event) => {
                    setRootOverride(event.target.value)
                    setSelectedId(undefined)
                    setFloat((previous) => (previous.open ? { ...previous, open: false } : previous))
                  },
                }, forest.roots.map((candidate) => {
                  const label = titleOf(candidate.node, summaries[candidate.id])
                  const total = 1 + countDescendants(candidate)
                  return h('option', { key: candidate.id, value: candidate.id }, `${label} · ${total}`)
                }))
              : null,
            h('button', { type: 'button', className: 'mm-btn', title: t('zoomOut'), onClick: () => zoom(ZOOM_OUT_FACTOR) }, '−'),
            h('button', { type: 'button', className: 'mm-btn', title: t('zoomIn'), onClick: () => zoom(ZOOM_IN_FACTOR) }, '+'),
            h('button', { type: 'button', className: 'mm-btn', onClick: () => fit(true) }, t('fit')),
            h('button', {
              type: 'button',
              className: 'mm-btn',
              title: t('exportHint'),
              disabled: exporting || rootTree === undefined,
              onClick: () => void exportImage(),
            }, exporting ? t('exporting') : t('exportImage')),
            h('button', {
              type: 'button',
              className: 'mm-btn',
              disabled: !hostConfig.available,
              onClick: () => void summarizeAll(),
            }, t('refreshAll')),
            h('button', {
              type: 'button',
              className: 'mm-btn',
              'data-active': showSubagents,
              onClick: () => setShowSubagents((value) => !value),
            }, t('showSubagents')),
            typeof rightSidebar?.toggleExpanded === 'function'
              ? h('button', {
                  type: 'button',
                  className: 'mm-btn',
                  title: t('rightSidebar'),
                  onClick: () => {
                    try {
                      rightSidebar.toggleExpanded()
                    } catch {
                      notify(t('openFailed'))
                    }
                  },
                }, t('rightSidebar'))
              : null,
          ),
        ),
        fetchError === true || hostConfig.available === false
          ? h('div', { className: 'mm-error' }, t('fetchFailed'))
          : null,
        h(
          'div',
          { className: 'mm-body' },
          h(
            'div',
            {
              className: 'mm-canvas',
              ref: canvasRef,
              tabIndex: 0,
              'data-dragging': dragRef.current !== undefined,
              onContextMenu: (event) => {
                event.preventDefault()
                fit(true)
              },
              onPointerDown: (event) => {
                if (event.button !== 0) return
                const target = event.target
                if (target !== null && typeof target.closest === 'function'
                  && target.closest('button, a, input, textarea, select, [contenteditable="true"]') !== null) return
                pressRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
              },
              onPointerMove: (event) => {
                const press = pressRef.current
                if (dragRef.current === undefined && press !== undefined) {
                  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < 4) return
                  pressRef.current = undefined
                  lastNodePointerRef.current = undefined
                  cancelViewAnimation()
                  dragRef.current = {
                    x: press.x,
                    y: press.y,
                    ox: viewRef.current.x,
                    oy: viewRef.current.y,
                  }
                  try {
                    event.currentTarget.setPointerCapture?.(event.pointerId)
                  } catch {
                    // Synthetic pointer events may not have a capturable pointer id.
                  }
                  event.currentTarget.dataset.dragging = 'true'
                }
                const drag = dragRef.current
                if (drag === undefined) return
                const next = {
                  ...viewRef.current,
                  x: drag.ox + event.clientX - drag.x,
                  y: drag.oy + event.clientY - drag.y,
                }
                viewRef.current = next
                setView(next)
              },
              onPointerUp: (event) => {
                pressRef.current = undefined
                if (dragRef.current === undefined) return
                dragRef.current = undefined
                event.currentTarget.dataset.dragging = 'false'
                try {
                  event.currentTarget.releasePointerCapture?.(event.pointerId)
                } catch {
                  // The pointer may already be gone.
                }
                suppressClickRef.current = true
                // The synthetic click that follows this pointerup is dispatched
                // in the same task; never leave the guard armed for a later click.
                setTimeout(() => {
                  suppressClickRef.current = false
                }, 0)
              },
              onPointerCancel: (event) => {
                pressRef.current = undefined
                dragRef.current = undefined
                event.currentTarget.dataset.dragging = 'false'
                try {
                  event.currentTarget.releasePointerCapture?.(event.pointerId)
                } catch {
                  // The pointer may already be gone.
                }
              },
            },
            h(
              'div',
              {
                className: 'mm-world',
                style: { transform: viewTransformStyle(view), width: layout.width, height: layout.height },
              },
              h(MapEdges, {
                edges: layout.edges,
                width: layout.width,
                height: layout.height,
                selectedId,
              }),
              layout.items.map((item) => h(NodeCard, {
                key: item.id,
                item,
                summary: summaries[item.id],
                pending: pending[item.id] === true,
                selected: selectedId === item.id,
                current: currentId === item.id,
                collapsed: collapsed.has(item.id),
                t,
                ...nodeActions,
              })),
            ),
          ),
          selected !== undefined && float.open !== true
            ? h(Drawer, {
                item: selected,
                summary: summaries[selected.id],
                pending: pending[selected.id] === true,
                t,
                ctx,
                current: currentId === selected.id,
                bridgeCount: topicOptions.filter((target) => target.id !== selected.id).length,
                onClose: () => setSelectedId(undefined),
                onOpen: (id) => void openFull(id),
                onFloat: (id) => void showChat(id),
                onChild: (id, brief) => void startChild(id, brief === true),
                onBranch: (id) => void startChild(id),
                onRename: openRename,
                onRefresh: (id) => void requestSummary(itemById.get(id)?.node, true),
                onBridge: startBridge,
                toast: notify,
              })
            : null,
        ),
        selected !== undefined && float.open !== true
          ? h('button', {
              type: 'button',
              className: 'mm-cta',
              onClick: () => void startChild(selected.id),
              title: t('newChildHint'),
            }, `＋ ${t('askChild')}`, h('kbd', null, t('floatShortcut')))
          : null,
        float.open === true && float.sessionId !== undefined
          ? h(FloatingConversation, {
              sessionId: float.sessionId,
              node: itemById.get(float.sessionId)?.node ?? list.byId?.[float.sessionId],
              parentLabel: float.parentId === undefined
                ? undefined
                : titleOf(list.byId?.[float.parentId] ?? { id: float.parentId }, summaries[float.parentId]),
              summary: summaries[float.sessionId],
              mode: float.mode,
              brief: float.brief,
              t,
              ctx,
              SessionProvider,
              renderFactorySlot,
              initialGeometry: geometry,
              minimized: float.minimized === true,
              maximized: float.maximized === true,
              boundsRef: rootRef,
              onGeometry: rememberGeometry,
              onMinimize: () => setFloatMinimized(true),
              onRestore: () => setFloatMinimized(false),
              onMaximize: () => setFloatMaximized(true),
              onRestoreSize: () => setFloatMaximized(false),
              onNewChild: () => void startChild(float.sessionId),
              onChildEngaged: engageChild,
              onRename: () => openRename(float.sessionId),
              onDelete: () => setDeleteTarget({
                id: float.sessionId,
                title: float.mode === 'child'
                  ? t('newChild')
                  : titleOf(list.byId?.[float.sessionId] ?? { id: float.sessionId }, summaries[float.sessionId]),
              }),
              onTurns: () => void openTurns(float.sessionId),
              onClose: closeFloat,
              onFull: () => void openFull(
                float.mode === 'child' && float.parentId !== undefined ? float.parentId : float.sessionId,
              ),
            })
          : null,
        renameTarget !== undefined
          ? h(RenameDialog, {
              target: renameTarget,
              t,
              onCancel: () => setRenameTarget(undefined),
              onRename: performRename,
            })
          : null,
        bridgeSource !== undefined
          ? h(BridgeDialog, {
              sourceLabel: bridgeSource.title,
              targets: bridgeTargets,
              t,
              onPick: (id) => void bridge(bridgeSource.id, id),
              onCancel: () => setBridgeSourceId(undefined),
            })
          : null,
        turnModal,
        deleteTarget !== undefined
          ? h('div', {
              className: 'mm-overlay',
              role: 'presentation',
              onMouseDown: (event) => {
                if (event.target === event.currentTarget && !deleting) setDeleteTarget(undefined)
              },
            },
            h('div', { className: 'mm-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('deleteTitle') },
              h('h2', { className: 'mm-modalTitle' }, t('deleteTitle')),
              h('p', { className: 'mm-modalText' }, `${deleteTarget.title} — ${t('deleteText')}`),
              h('div', { className: 'mm-modalFoot' },
                h('button', {
                  type: 'button',
                  className: 'mm-btn',
                  disabled: deleting,
                  onClick: () => setDeleteTarget(undefined),
                }, t('cancel')),
                h('button', {
                  type: 'button',
                  className: 'mm-btn primary',
                  disabled: deleting,
                  onClick: () => void confirmDelete(),
                }, deleting ? t('deleting') : t('delete')))))
          : null,
        toast !== undefined ? h('div', { className: 'mm-toast', role: 'status' }, toast) : null,
      )
    }

    /* `apply` runs inside the client Cordis fiber; components reach the same
     * context through this module-scope binding. */
    let REACT_CTX

    const inject = ['slots', 'sessions', 'locale', 'layout', 'uiWorkspace']

    /* ── left sidebar: sessions nested by fork parent ───────────────────── */

    const SIDEBAR_TREE_STEP = 12

    /**
     * The official sidebar lists a workspace's sessions flat. This decorator
     * turns that list into a render-only parent/child tree: session rows keep
     * their DOM identity and handlers, while `order` arranges them visually
     * and extra padding indents descendants. The Session store (plus the
     * plugin's local fork-parent memory) is the only source of truth for
     * parentId; nothing is persisted or rewritten in DSH.
     *
     * Only the official row contract is touched (`data-row-key="session:…"`
     * inside a `groupSection`). Other sidebar plugins, the flat list view and
     * the search results are left alone.
     */
    function installSidebarSessionTree(ctx) {
      if (typeof document === 'undefined' || typeof MutationObserver !== 'function') return undefined
      const body = document.body
      if (body === undefined || body === null) return undefined
      const store = ctx.sessions?.list
      const raf = typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame
        : (callback) => setTimeout(callback, 16)
      const cancel = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout
      let frame
      let disposed = false
      const sectionCache = new WeakMap()
      let lastShapeKey

      /* A session-list snapshot replaces every summary object even when only a
       * title or a projection changed. The sidebar order depends only on ids,
       * parents and blankness; everything else can keep the current DOM. */
      const snapshotShapeKey = (snapshot) => {
        if (snapshot === undefined || snapshot === null) return ''
        const byId = snapshot.byId ?? {}
        let key = ''
        for (const id of Object.keys(byId)) {
          const node = byId[id]
          key += `${id}\u0000${parentIdOf(node) ?? ''}\u0000${node.blank === true ? '1' : '0'}\n`
        }
        return key
      }
      lastShapeKey = snapshotShapeKey(store?.getSnapshot?.())

      const schedule = () => {
        if (disposed || frame !== undefined) return
        frame = raf(() => {
          frame = undefined
          decorate()
        })
      }

      const decorateSection = (section, byId) => {
        const children = Array.from(section.children)
        const entries = []
        for (const child of children) {
          // DSH 0.3 nests child Workspaces in a role="group" wrapper that
          // contains its own groupSection; those rows belong to that section.
          if (child.querySelector?.('[class*="groupSection"]') != null) continue
          const row = typeof child.matches === 'function' && child.matches('[data-row-key^="session:"]')
            ? child
            : child.querySelector?.('[data-row-key^="session:"]')
          if (row === undefined || row === null) continue
          const id = String(row.dataset.rowKey ?? '').slice('session:'.length)
          if (id === '') continue
          entries.push({ child, row, id })
        }
        if (entries.length === 0) return
        const known = new Set(entries.map((entry) => entry.id))
        const childrenOf = new Map()
        const roots = []
        for (const entry of entries) {
          const parentId = parentIdOf(byId[entry.id] ?? { id: entry.id })
          if (parentId !== undefined && known.has(parentId)) {
            const siblings = childrenOf.get(parentId)
            if (siblings === undefined) childrenOf.set(parentId, [entry])
            else siblings.push(entry)
          } else {
            roots.push(entry)
          }
        }
        const visual = []
        const seen = new Set()
        const walk = (entry, depth) => {
          if (seen.has(entry.id)) return
          seen.add(entry.id)
          visual.push({ ...entry, depth })
          const kids = childrenOf.get(entry.id) ?? []
          for (const kid of kids) walk(kid, depth + 1)
        }
        /* DSH pins the blank "new session" row above the list. The request is
         * to keep tree order only, so that placeholder joins the root level at
         * the end instead of jumping over existing topics. */
        const ordinaryRoots = []
        const blankRoots = []
        for (const root of roots) {
          if (byId[root.id]?.blank === true) blankRoots.push(root)
          else ordinaryRoots.push(root)
        }
        for (const root of [...ordinaryRoots, ...blankRoots]) walk(root, 0)
        // A malformed parent cycle must not hide rows: show leftovers at root level.
        for (const entry of entries) if (!seen.has(entry.id)) visual.push({ ...entry, depth: 0 })

        const firstIndex = children.indexOf(entries[0].child)
        const lastIndex = children.indexOf(entries[entries.length - 1].child)
        const ordered = [
          ...children.slice(0, firstIndex),
          ...visual.map((entry) => entry.child),
          ...children.slice(lastIndex + 1),
        ]
        const cached = sectionCache.get(section)
        if (cached !== undefined
          && cached.ordered.length === ordered.length
          && cached.ordered.every((child, index) => child === ordered[index])
          && cached.rows.length === visual.length
          && cached.rows.every((entry, index) => (
            entry.row === visual[index].row && entry.depth === visual[index].depth
          ))) return

        // Read every unseen base padding before writing any row style, so a
        // batch of new rows does not interleave style reads and writes.
        for (const entry of visual) {
          if (entry.row.dataset.mmBasePad !== undefined) continue
          const padding = Number.parseFloat(getComputedStyle(entry.row).paddingInlineStart)
          entry.row.dataset.mmBasePad = String(Number.isFinite(padding) ? padding : 9)
        }

        if (section.dataset.mmSessionTree !== '1') {
          section.dataset.mmSessionTree = '1'
          section.style.display = 'flex'
          section.style.flexDirection = 'column'
        }

        /* Keep integer gaps in `order` so one inserted or removed row does not
         * rewrite the order of every sibling (which forced a full-list layout
         * on every add/delete). Existing values are kept while they stay
         * monotonic; only new rows get interpolated values, with a full
         * renumber when a gap has been exhausted or the tree reorders. */
        const ORDER_STEP = 1024
        const rawOrders = ordered.map((child) => {
          const raw = child.style.order
          if (raw === '') return undefined
          const value = Number(raw)
          return Number.isFinite(value) ? value : undefined
        })
        let renumber = cached === undefined
        if (!renumber) {
          let previous = -Infinity
          for (const value of rawOrders) {
            if (value === undefined) continue
            if (value <= previous) {
              renumber = true
              break
            }
            previous = value
          }
        }
        if (!renumber) {
          let index = 0
          while (index < ordered.length) {
            if (rawOrders[index] !== undefined) {
              index += 1
              continue
            }
            let end = index
            while (end < ordered.length && rawOrders[end] === undefined) end += 1
            const count = end - index
            const before = index > 0 ? rawOrders[index - 1] : undefined
            const after = end < ordered.length ? rawOrders[end] : undefined
            if (before !== undefined && after !== undefined) {
              const available = after - before - 1
              if (available < count) {
                renumber = true
                break
              }
              for (let offset = 0; offset < count; offset += 1) {
                const value = before + Math.floor(((available + 1) * (offset + 1)) / (count + 1))
                const child = ordered[index + offset]
                const order = String(value)
                if (child.style.order !== order) child.style.order = order
              }
            } else if (before !== undefined) {
              for (let offset = 0; offset < count; offset += 1) {
                const child = ordered[index + offset]
                const order = String(before + ORDER_STEP * (offset + 1))
                if (child.style.order !== order) child.style.order = order
              }
            } else if (after !== undefined) {
              for (let offset = 0; offset < count; offset += 1) {
                const child = ordered[index + offset]
                const order = String(after - ORDER_STEP * (count - offset))
                if (child.style.order !== order) child.style.order = order
              }
            } else {
              for (let offset = 0; offset < count; offset += 1) {
                const child = ordered[index + offset]
                const order = String((index + offset) * ORDER_STEP)
                if (child.style.order !== order) child.style.order = order
              }
            }
            index = end
          }
        }
        if (renumber) {
          ordered.forEach((child, index) => {
            const order = String(index * ORDER_STEP)
            if (child.style.order !== order) child.style.order = order
          })
        }
        for (const child of ordered) {
          if (child.style.flex !== '0 0 auto') child.style.flex = '0 0 auto'
        }
        for (const entry of visual) {
          const row = entry.row
          // Clean markers left by the earlier line-drawing version.
          if (row.dataset.mmFork !== undefined) delete row.dataset.mmFork
          if (row.dataset.mmLast !== undefined) delete row.dataset.mmLast
          if (row.style.getPropertyValue('--mm-tree-depth') !== '') row.style.removeProperty('--mm-tree-depth')
          if (row.style.getPropertyValue('--mm-tree-base') !== '') row.style.removeProperty('--mm-tree-base')
          const base = Number.parseFloat(row.dataset.mmBasePad)
          const offset = Number.isFinite(base) ? base : 9
          const padding = `${offset + entry.depth * SIDEBAR_TREE_STEP}px`
          if (row.style.paddingInlineStart !== padding) row.style.paddingInlineStart = padding
        }
        sectionCache.set(section, {
          ordered,
          rows: visual.map((entry) => ({ row: entry.row, depth: entry.depth })),
        })
      }

      const decorate = () => {
        if (disposed) return
        const snapshot = store?.getSnapshot?.()
        lastShapeKey = snapshotShapeKey(snapshot)
        const byId = snapshot?.byId ?? {}
        for (const section of body.querySelectorAll('[class*="groupSection"]')) {
          decorateSection(section, byId)
        }
      }

      const observer = new MutationObserver((records) => {
        for (const record of records) {
          const target = record.target
          if (target instanceof Element) {
            const owner = target.closest?.('[class*="groupSection"], .mm-root')
            if (owner !== null && owner !== undefined) {
              if (owner.classList?.contains('mm-root') === true) continue
              // Text/metadata updates inside an existing session row do not
              // change the tree order or indentation; only structural changes
              // need a full decoration pass.
              if (record.type === 'attributes') {
                if (record.attributeName === 'data-row-key') {
                  schedule()
                  return
                }
                continue
              }
              if (target.closest?.('[data-row-key^="session:"]') !== null) continue
              for (const node of [...(record.addedNodes ?? []), ...(record.removedNodes ?? [])]) {
                if (!(node instanceof Element)) continue
                if (node.matches?.('[data-row-key^="session:"]') === true
                  || node.querySelector?.('[data-row-key^="session:"]') !== null
                  || node.matches?.('[class*="groupSection"]') === true
                  || node.querySelector?.('[class*="groupSection"]') !== null) {
                  schedule()
                  return
                }
              }
            }
          }
          for (const node of record.addedNodes ?? []) {
            if (!(node instanceof Element)) continue
            if (node.closest?.('.mm-root') !== null) continue
            if (node.matches?.('[class*="groupSection"]') === true
              || node.querySelector?.('[class*="groupSection"]') !== null) {
              schedule()
              return
            }
          }
        }
      })
      observer.observe(body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-row-key', 'aria-expanded'],
      })
      const unsubscribe = typeof store?.subscribe === 'function'
        ? store.subscribe(() => {
            const key = snapshotShapeKey(store.getSnapshot())
            if (key === lastShapeKey) return
            lastShapeKey = key
            schedule()
          })
        : undefined
      schedule()
      return () => {
        disposed = true
        observer.disconnect()
        if (typeof unsubscribe === 'function') unsubscribe()
        if (frame !== undefined) cancel(frame)
      }
    }

    function apply(ctx) {
      REACT_CTX = ctx
      MODE.mapHome = readMapHome()
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'mindmap: dictionaries')
      ctx.effect(() => installSidebarSessionTree(ctx), 'mindmap: sidebar session tree')
      const t = ctx.locale.bind(NS)

      let mapSurfaceDispose
      const enableMapSurface = () => {
        if (mapSurfaceDispose !== undefined) return
        mapSurfaceDispose = ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          // Shadow the default conversation cell while the map is on. Then
          // panelInfo.activePanelId stays null and the native right sidebar
          // continues to mount beside the map. A lower priority wins the cell.
          key: 'conversation',
          priority: -1,
          locale: NS,
          label: () => t('panel'),
          // A non-root child gives this entry the standard SessionProvider and
          // lets the floating window host the official conversation content.
          children: {
            'mindmap.session-host': { kind: 'single', scope: 'session' },
          },
        }, App))
      }
      const disableMapSurface = () => {
        if (mapSurfaceDispose === undefined) return
        const dispose = mapSurfaceDispose
        mapSurfaceDispose = undefined
        try {
          dispose()
        } catch {
          // The slot may already be tearing down during plugin unload.
        }
      }
      const ensureMap = () => {
        enableMapSurface()
        try {
          ctx.layout.selectPanel(null)
        } catch {
          // Layout may not have committed the panel registry yet.
        }
      }
      MODE.ensureMap = ensureMap
      MODE.showMap = () => {
        MODE.mapHome = true
        writeStorage(MAP_HOME_KEY, true)
        ensureMap()
      }
      MODE.suspendMap = () => {
        disableMapSurface()
        try {
          ctx.layout.selectPanel(null)
        } catch {
          // Already on the conversation panel.
        }
      }

      /* Selecting the sidebar entry (key `mindmap`) only redirects here. */
      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
        locale: NS,
        label: () => t('panel'),
      }, MapRedirect))

      if (MODE.mapHome) {
        enableMapSurface()
        setTimeout(() => {
          if (!MODE.mapHome || MODE.bypass) return
          try {
            ctx.layout.selectPanel(null)
          } catch {
            // Layout may not have committed the panel registry yet.
          }
        }, 0)
      }
      ctx.effect(() => () => {
        MODE.showMap = undefined
        MODE.suspendMap = undefined
        MODE.ensureMap = undefined
        disableMapSurface()
      }, 'mindmap: map surface')

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 20,
        locale: NS,
        label: () => t('panel'),
      }, IconMindmap))

      /* In map-home mode a Session selection (left sidebar, search, a plugin)
       * must load the map instead of switching the main panel to conversation.
       * uiWorkspace.openSession already retains/selects the session; only the
       * panel choice is overridden, so the right sidebar follows normally. */
      const workspace = ctx.uiWorkspace
      const originalOpenSession = workspace?.openSession
      if (workspace !== undefined && typeof originalOpenSession === 'function') {
        try {
          workspace.openSession = function guardedOpenSession(target, ...rest) {
            const result = originalOpenSession.apply(this, [target, ...rest])
            if (MODE.mapHome && !MODE.bypass) {
              /* A Session selected outside the map (left sidebar, search,
               * another plugin) reloads the map and closes the previous
               * float so the new map is visible. */
              try {
                MODE.onSessionSelect?.(target)
              } catch {
                // The map may be unmounting during HMR.
              }
              try {
                MODE.ensureMap?.()
              } catch {
                // The map surface is between registrations during HMR.
              }
            }
            return result
          }
          ctx.effect(() => () => {
            if (workspace.openSession !== originalOpenSession) workspace.openSession = originalOpenSession
          }, 'mindmap: openSession guard')
        } catch {
          // A frozen service still leaves the Session selection untouched.
        }
      }
    }

    exports.name = 'mindmap'
    exports.inject = inject
    exports.apply = apply
    exports.__test = {
      buildForest,
      layoutTree,
      edgePath,
      fitView,
      centerItemView,
      zoomViewAt,
      clampScale,
      viewTransformStyle,
      exportFileName,
      exportScale,
      buildExportScene,
      parseCssColor,
      withAlpha,
      wrapCanvasText,
      ellipsizeCanvasText,
      renderExportCanvas,
      paintMapScene,
      readExportTheme,
      draftTextOf,
      NodeCard,
      Drawer,
      BridgeDialog,
      collectTopicOptions,
      titleOf,
      titleIsAi,
      frozenTitleOf,
      autoTitleToPersist,
      relTime,
      makeT,
      parentIdOf,
      rememberForkParent,
      forgetForkParent,
      subscribeForkParents,
      refreshForkedChild,
      isForkUnavailable,
      forkChild,
      shouldShowHero,
      isHiddenDraft,
      selectedSessionIdFromStorage,
      preloadOlderHistory,
      FLOAT_RETAIN_OPTIONS,
      isChildEngaged,
      dictionaries: { zh, en },
      constants: {
        NODE_W, NODE_H, GAP_X, GAP_Y, PAD, PANEL_ID,
        DEFAULT_SCALE, MIN_SCALE, MAX_SCALE, ZOOM_IN_FACTOR, ZOOM_OUT_FACTOR, VIEW_TRANSITION_MS,
        EXPORT_SCALE, EXPORT_MAX_SIDE, EXPORT_MAX_AREA,
      },
    }
    return module.exports
  },
})
