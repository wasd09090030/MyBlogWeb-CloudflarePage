const initTabs = (root: HTMLElement) => {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-content-tab]')]
  const panels = [...root.querySelectorAll<HTMLElement>('[data-content-tab-panel]')]
  if (tabs.length === 0 || panels.length === 0) return

  const activate = (index: number, moveFocus = false) => {
    tabs.forEach((tab, tabIndex) => {
      const active = tabIndex === index
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
    })
    panels.forEach((panel, panelIndex) => {
      panel.hidden = panelIndex !== index
    })
    if (moveFocus) tabs[index]?.focus()
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(index))
    tab.addEventListener('keydown', (event) => {
      let nextIndex = index
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length
      else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length
      else if (event.key === 'Home') nextIndex = 0
      else if (event.key === 'End') nextIndex = tabs.length - 1
      else return
      event.preventDefault()
      activate(nextIndex, true)
    })
  })

  root.dataset.enhanced = 'true'
  activate(0)
}

const initImageLightbox = () => {
  const figures = [...document.querySelectorAll<HTMLElement>('[data-content-image][data-zoomable]')]
  if (figures.length === 0) return

  const dialog = document.createElement('dialog')
  dialog.className = 'content-lightbox'
  const closeButton = document.createElement('button')
  closeButton.type = 'button'
  closeButton.className = 'content-lightbox__close'
  closeButton.setAttribute('aria-label', '关闭图片预览')
  closeButton.textContent = '×'
  const image = document.createElement('img')
  image.alt = ''
  dialog.append(closeButton, image)
  document.body.append(dialog)

  figures.forEach((figure) => {
    const source = figure.querySelector<HTMLImageElement>('img')
    if (!source) return
    source.tabIndex = 0
    source.setAttribute('role', 'button')
    source.setAttribute('aria-label', '放大查看图片')
    const open = () => {
      image.src = source.currentSrc || source.src
      image.alt = source.alt
      dialog.showModal()
    }
    source.addEventListener('click', open)
    source.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        open()
      }
    })
  })

  closeButton.addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close()
  })
  dialog.addEventListener('close', () => image.removeAttribute('src'))
}

const getEmbedUrl = (rawUrl: string): string | null => {
  try {
    const url = new URL(rawUrl)
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.slice(1)
      return /^[A-Za-z0-9_-]{6,}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null
    }
    if (url.hostname.endsWith('youtube.com')) {
      const id = url.searchParams.get('v') || url.pathname.match(/\/embed\/([^/]+)/)?.[1]
      return id && /^[A-Za-z0-9_-]{6,}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null
    }
    if (url.hostname.endsWith('bilibili.com')) {
      const id = url.pathname.match(/\/video\/(BV[A-Za-z0-9]+)/i)?.[1]
      return id ? `https://player.bilibili.com/player.html?bvid=${id}&autoplay=0` : null
    }
  } catch {
    return null
  }
  return null
}

const initEmbeds = () => {
  document.querySelectorAll<HTMLElement>('[data-content-embed]').forEach((container) => {
    const url = container.dataset.url || ''
    const embedUrl = getEmbedUrl(url)
    if (!embedUrl) return
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'content-embed__load'
    button.textContent = '加载嵌入内容'
    button.addEventListener('click', () => {
      const iframe = document.createElement('iframe')
      iframe.src = embedUrl
      iframe.title = '嵌入内容'
      iframe.loading = 'lazy'
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture'
      iframe.allowFullscreen = true
      iframe.referrerPolicy = 'strict-origin-when-cross-origin'
      container.replaceChildren(iframe)
    })
    container.append(button)
  })
}

const WORKER_SOURCE = `
self.onmessage = function(event) {
  const logs = [];
  const write = function() {
    const parts = Array.prototype.slice.call(arguments).map(function(value) {
      if (typeof value === 'string') return value;
      try { return JSON.stringify(value, null, 2); } catch (_) { return String(value); }
    });
    logs.push(parts.join(' '));
  };
  try {
    const fn = new Function('console', event.data);
    const result = fn({ log: write, warn: write, error: write, info: write });
    let output = logs.join('\\n');
    if (!output && result !== undefined) output = String(result);
    if (!output) output = '✓ 代码执行成功（无输出）';
    self.postMessage({ ok: true, output: output });
  } catch (error) {
    self.postMessage({ ok: false, output: '❌ 错误: ' + (error && error.message ? error.message : String(error)) });
  }
};
`

const initCodePlaygrounds = () => {
  document.querySelectorAll<HTMLElement>('[data-content-playground]').forEach((container) => {
    const code = container.querySelector<HTMLElement>('pre code')
    if (!code) return

    const copyButton = container.querySelector<HTMLButtonElement>('[data-playground-copy]')
    copyButton?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent || '')
        copyButton.textContent = '已复制'
      } catch {
        copyButton.textContent = '复制失败'
      }
      window.setTimeout(() => { copyButton.textContent = '复制代码' }, 1600)
    })

    const runButton = container.querySelector<HTMLButtonElement>('[data-playground-run]')
    const output = container.querySelector<HTMLElement>('[data-playground-output]')
    if (!runButton || !output || !container.hasAttribute('data-runnable')) return

    runButton.addEventListener('click', async () => {
      runButton.disabled = true
      runButton.textContent = '运行中…'
      output.hidden = false
      output.textContent = '正在运行…'

      const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' })
      const url = URL.createObjectURL(blob)
      const worker = new Worker(url)

      try {
        const result = await new Promise<{ ok: boolean; output: string }>((resolve) => {
          const timeout = window.setTimeout(() => {
            worker.terminate()
            resolve({ ok: false, output: '⏱ 超时：代码执行超过 5 秒被终止' })
          }, 5000)

          worker.onmessage = (event: MessageEvent<{ ok: boolean; output: string }>) => {
            window.clearTimeout(timeout)
            worker.terminate()
            resolve(event.data)
          }
          worker.onerror = (event) => {
            window.clearTimeout(timeout)
            worker.terminate()
            resolve({ ok: false, output: `❌ Worker 错误: ${event.message}` })
          }
          worker.postMessage(code.textContent || '')
        })
        output.textContent = result.output
      } catch (error) {
        output.textContent = `❌ 无法启动沙箱: ${error instanceof Error ? error.message : '未知错误'}`
      } finally {
        URL.revokeObjectURL(url)
        runButton.disabled = false
        runButton.textContent = '运行'
      }
    })
  })
}

const init = () => {
  document.querySelectorAll<HTMLElement>('[data-content-tabs]').forEach(initTabs)
  initImageLightbox()
  initEmbeds()
  initCodePlaygrounds()
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true })
else init()
