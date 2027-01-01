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
    const open = (event?: Event) => {
      event?.preventDefault()
      event?.stopPropagation()
      image.src = source.currentSrc || source.src
      image.alt = source.alt
      dialog.showModal()
    }
    source.addEventListener('click', open)
    source.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') open(event)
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
    if (container.querySelector('iframe') || container.dataset.enhanced === 'true') return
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
    container.dataset.enhanced = 'true'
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

const copyCodeText = async (text: string, focusTarget?: HTMLElement | null): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the selection-based fallback.
  }

  const previousFocus = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : focusTarget
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.append(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    textarea.remove()
    const nextFocus = focusTarget || previousFocus
    nextFocus?.focus({ preventScroll: true })
  }
}

const initCodeBlocks = () => {
  document.querySelectorAll<HTMLPreElement>('.article-prose pre').forEach((pre) => {
    if (pre.dataset.codeBlockEnhanced === 'true' || pre.closest('[data-content-playground]')) return
    pre.dataset.codeBlockEnhanced = 'true'

    const wrapper = document.createElement('div')
    wrapper.className = 'article-code-block'
    wrapper.dataset.codeBlock = ''

    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'article-code-block__copy'
    button.dataset.codeCopy = ''
    button.setAttribute('aria-label', '复制代码')

    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    icon.setAttribute('viewBox', '0 0 24 24')
    icon.setAttribute('aria-hidden', 'true')
    const iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    iconPath.setAttribute('d', 'M9 9h10v10H9zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1')
    icon.append(iconPath)

    const label = document.createElement('span')
    label.textContent = '复制'
    button.append(icon, label)

    const language = (pre.dataset.language || [...pre.querySelector('code')?.classList || []].find(name => name.startsWith('language-'))?.slice('language-'.length) || '').trim()
    pre.tabIndex = 0
    pre.setAttribute('role', 'region')

    pre.before(wrapper)
    wrapper.append(pre, button)

    const syncOverflow = () => {
      const overflowing = pre.scrollWidth > pre.clientWidth + 1
      wrapper.classList.toggle('is-scrollable', overflowing)
      wrapper.classList.toggle(
        'is-scrolled-end',
        !overflowing || pre.scrollLeft + pre.clientWidth >= pre.scrollWidth - 1
      )
      pre.setAttribute(
        'aria-label',
        `${language ? `${language.toUpperCase()} ` : ''}代码块${overflowing ? '，可横向滚动' : ''}`
      )
    }
    pre.addEventListener('scroll', syncOverflow, { passive: true })
    const ResizeObserverCtor = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver
    if (ResizeObserverCtor) {
      const observer = new ResizeObserverCtor(syncOverflow)
      observer.observe(pre)
      ;(wrapper as HTMLElement & { __codeResizeObserver?: ResizeObserver }).__codeResizeObserver = observer
    } else {
      window.addEventListener('resize', syncOverflow, { passive: true })
    }
    window.requestAnimationFrame(syncOverflow)

    let resetTimer = 0
    button.addEventListener('click', async () => {
      const copied = await copyCodeText(pre.textContent || '', button)
      button.classList.toggle('is-copied', copied)
      label.textContent = copied ? '已复制' : '复制失败'
      button.setAttribute('aria-label', copied ? '代码已复制' : '复制失败，请重试')
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        button.classList.remove('is-copied')
        label.textContent = '复制'
        button.setAttribute('aria-label', '复制代码')
      }, 1600)
    })
  })
}

const initStarRatings = () => {
  document.querySelectorAll<HTMLElement>('[data-content-star-rating]').forEach((root) => {
    if (root.dataset.enhanced === 'true') return
    root.dataset.enhanced = 'true'
    if (root.dataset.readonly !== 'false') return

    const maxStars = Math.max(1, Number(root.dataset.maxStars) || 5)
    const stars = [...root.querySelectorAll<HTMLElement>('[data-star-fill]')]
    const inputs = [...root.querySelectorAll<HTMLButtonElement>('[data-star-input]')]
    const score = root.querySelector<HTMLElement>('[data-star-score]')
    const label = root.querySelector<HTMLElement>('.content-star-rating__label')?.textContent?.replace(/:$/, '') || ''
    let rating = Number(root.dataset.rating) || 0

    const update = (value: number, notify = true) => {
      rating = Math.round(Math.min(maxStars, Math.max(0, value)) * 2) / 2
      root.dataset.rating = String(rating)
      stars.forEach((star, index) => {
        const diff = rating - index
        star.dataset.starFill = String(diff >= 1 ? 100 : diff >= 0.5 ? 50 : 0)
      })
      inputs.forEach((input, index) => {
        input.setAttribute('aria-checked', String(Math.round(rating) === index + 1))
      })
      if (score) score.textContent = `${rating.toFixed(1)} / ${maxStars}`
      root.setAttribute('aria-label', `${label ? `${label}: ` : ''}${rating.toFixed(1)} / ${maxStars}`)
      if (notify) {
        root.dispatchEvent(new CustomEvent('content-star-change', { detail: { rating } }))
      }
    }

    inputs.forEach((input, index) => {
      input.addEventListener('click', (event) => {
        const rect = input.getBoundingClientRect()
        const pointerHalf = event.detail > 0 && rect.width > 0 && event.clientX - rect.left < rect.width / 2
        update(index + 1 - (pointerHalf ? 0.5 : 0))
      })
    })

    root.addEventListener('keydown', (event) => {
      if (!(event.target instanceof HTMLButtonElement) || !inputs.includes(event.target)) return
      let next = rating
      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next += 0.5
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next -= 0.5
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = maxStars
      else return
      event.preventDefault()
      update(next)
    })

    update(rating, false)
  })
}

const initSteps = () => {
  document.querySelectorAll<HTMLElement>('[data-content-steps]').forEach((root) => {
    if (root.dataset.enhanced === 'true') return
    root.dataset.enhanced = 'true'

    const total = Math.max(0, Number(root.dataset.total) || 0)
    if (total === 0) return
    const status = root.dataset.status || 'process'
    const items = [...root.querySelectorAll<HTMLElement>('[data-step-index]')]
    const prev = root.querySelector<HTMLButtonElement>('[data-steps-prev]')
    const next = root.querySelector<HTMLButtonElement>('[data-steps-next]')
    const complete = root.querySelector<HTMLButtonElement>('[data-steps-complete]')
    let current = Math.min(total, Math.max(1, Number(root.dataset.current) || 1))

    const update = (value: number, notify = true) => {
      current = Math.min(total, Math.max(1, Math.round(value)))
      root.dataset.current = String(current)
      items.forEach((item, index) => {
        const step = index + 1
        item.classList.remove(
          'content-steps__item--process',
          'content-steps__item--finish',
          'content-steps__item--error',
          'content-steps__item--wait'
        )
        const state = step === current ? status : step < current ? 'finish' : 'wait'
        item.classList.add(`content-steps__item--${state}`)
        if (step === current) item.setAttribute('aria-current', 'step')
        else item.removeAttribute('aria-current')
      })
      if (prev) prev.disabled = current <= 1
      if (next) next.hidden = current >= total
      if (complete) complete.hidden = current < total
      if (notify) {
        root.dispatchEvent(new CustomEvent('content-steps-change', { detail: { current } }))
      }
    }

    root.addEventListener('click', (event) => {
      const target = event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-step-select]')
        : null
      if (!target || !root.contains(target)) return
      update(Number(target.dataset.stepSelect))
    })
    prev?.addEventListener('click', () => update(current - 1))
    next?.addEventListener('click', () => update(current + 1))
    complete?.addEventListener('click', () => {
      root.dataset.completed = 'true'
      root.classList.add('is-complete')
      root.dispatchEvent(new CustomEvent('content-steps-complete', { detail: { current } }))
    })
    update(current, false)
  })
}

const initImageComparisons = () => {
  document.querySelectorAll<HTMLElement>('[data-content-image-comparison]').forEach((root) => {
    if (root.dataset.enhanced === 'true') return
    root.dataset.enhanced = 'true'
    const handle = root.querySelector<HTMLElement>('[data-comparison-handle]')
    if (!handle) return

    let position = 50
    let dragging = false
    const update = (value: number, notify = true) => {
      position = Math.min(100, Math.max(0, Math.round(value)))
      root.dataset.comparisonPosition = String(position)
      root.style.setProperty('--comparison-position', `${position}%`)
      handle.setAttribute('aria-valuenow', String(position))
      handle.setAttribute('aria-valuetext', `${position}%`)
      if (notify) {
        root.dispatchEvent(new CustomEvent('content-comparison-change', { detail: { position } }))
      }
    }
    const updateFromPointer = (clientX: number) => {
      const rect = root.getBoundingClientRect()
      if (rect.width <= 0) return
      update(((clientX - rect.left) / rect.width) * 100)
    }

    root.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return
      dragging = true
      root.setPointerCapture?.(event.pointerId)
      updateFromPointer(event.clientX)
      event.preventDefault()
    })
    root.addEventListener('pointermove', (event) => {
      if (dragging) updateFromPointer(event.clientX)
    })
    const finishDrag = (event: PointerEvent) => {
      if (!dragging) return
      dragging = false
      updateFromPointer(event.clientX)
      if (root.hasPointerCapture?.(event.pointerId)) root.releasePointerCapture(event.pointerId)
    }
    root.addEventListener('pointerup', finishDrag)
    root.addEventListener('pointercancel', finishDrag)

    handle.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 10 : 1
      let next = position
      if (event.key === 'ArrowLeft') next -= step
      else if (event.key === 'ArrowRight') next += step
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = 100
      else return
      event.preventDefault()
      update(next)
    })

    update(50, false)
  })
}

const initTypewriters = () => {
  document.querySelectorAll<HTMLElement>('[data-content-typewriter]').forEach((root) => {
    if (root.dataset.enhanced === 'true') return
    root.dataset.enhanced = 'true'
    const target = root.querySelector<HTMLElement>('[data-typewriter-text]')
    if (!target) return
    const fullText = target.textContent || ''
    if (!fullText) return
    const speed = Math.max(10, Number(root.dataset.speed) || 60)
    const delay = Math.max(0, Number(root.dataset.delay) || 0)
    const loop = root.dataset.loop === 'true'
    let index = 0
    let timer = 0

    const typeNext = () => {
      if (index >= fullText.length) {
        if (loop) {
          timer = window.setTimeout(() => {
            index = 0
            target.textContent = ''
            typeNext()
          }, 1200)
        }
        return
      }
      index += 1
      target.textContent = fullText.slice(0, index)
      timer = window.setTimeout(typeNext, speed)
    }

    timer = window.setTimeout(() => {
      index = 0
      target.textContent = ''
      typeNext()
    }, delay)

    root.addEventListener('content-typewriter-stop', () => window.clearTimeout(timer))
  })
}

const formatGitHubNumber = (value: number): string => {
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`
  return String(value)
}

const formatGitHubDate = (value: string | null | undefined): string => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const days = Math.ceil(Math.abs(Date.now() - date.getTime()) / 86_400_000)
  if (days === 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 30) return `${days} 天前`
  if (days < 365) return `${Math.floor(days / 30)} 个月前`
  return `${Math.floor(days / 365)} 年前`
}

const initGithubCards = () => {
  document.querySelectorAll<HTMLElement>('[data-content-github-card]').forEach((root) => {
    if (root.dataset.enhanced === 'true') return
    root.dataset.enhanced = 'true'
    const repo = root.dataset.repo
    const apiUrl = root.dataset.api
    const body = root.querySelector<HTMLElement>('[data-github-card-body]')
    if (!repo || !apiUrl || !body) return

    fetch(apiUrl, { headers: { Accept: 'application/vnd.github+json' } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`GitHub API ${response.status}`)
        return await response.json() as {
          description?: string | null
          stargazers_count?: number
          forks_count?: number
          open_issues_count?: number
          language?: string | null
          license?: { spdx_id?: string | null } | null
          updated_at?: string | null
        }
      })
      .then((data) => {
        const nodes: HTMLElement[] = []
        const description = document.createElement('p')
        description.className = 'content-github-card__description'
        description.textContent = data.description || '暂无仓库描述'
        nodes.push(description)

        const stats = document.createElement('div')
        stats.className = 'content-github-card__stats'
        stats.append(
          document.createTextNode(`★ ${formatGitHubNumber(Number(data.stargazers_count) || 0)}`),
          document.createTextNode(`Fork ${formatGitHubNumber(Number(data.forks_count) || 0)}`),
          document.createTextNode(`Issue ${formatGitHubNumber(Number(data.open_issues_count) || 0)}`)
        )
        nodes.push(stats)

        const meta = document.createElement('div')
        meta.className = 'content-github-card__meta'
        if (data.language) meta.append(document.createTextNode(data.language))
        if (data.license?.spdx_id) meta.append(document.createTextNode(data.license.spdx_id))
        const updated = formatGitHubDate(data.updated_at)
        if (updated) meta.append(document.createTextNode(`更新于 ${updated}`))
        if (meta.childNodes.length > 0) nodes.push(meta)
        body.replaceChildren(...nodes)
      })
      .catch(() => {
        const error = document.createElement('p')
        error.className = 'content-github-card__error'
        error.textContent = '仓库信息暂时无法加载，仍可点击上方链接访问。'
        body.replaceChildren(error)
      })
  })
}

const initSpoilers = () => {
  document.querySelectorAll<HTMLDetailsElement>('[data-content-spoiler]').forEach((root) => {
    if (root.dataset.enhanced === 'true') return
    root.dataset.enhanced = 'true'
    const hint = root.querySelector<HTMLElement>('[data-spoiler-hint]')
    const clickText = root.dataset.clickText || '点击展示剧透内容'
    const sync = () => {
      if (hint) hint.textContent = root.open ? '点击隐藏' : clickText
    }
    root.addEventListener('toggle', sync)
    root.querySelector('summary')?.addEventListener('click', () => {
      const nextOpen = !root.open
      if (hint) hint.textContent = nextOpen ? '点击隐藏' : clickText
    })
    sync()
  })
}

const init = () => {
  document.querySelectorAll<HTMLElement>('[data-content-tabs]').forEach(initTabs)
  initStarRatings()
  initSteps()
  initImageComparisons()
  initTypewriters()
  initGithubCards()
  initSpoilers()
  initImageLightbox()
  initEmbeds()
  initCodePlaygrounds()
  initCodeBlocks()
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true })
else init()
