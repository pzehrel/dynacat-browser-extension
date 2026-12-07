import { asWidgetId } from './server'

const htmlNamespace = 'http://www.w3.org/1999/xhtml'
const svgNamespace = 'http://www.w3.org/2000/svg'
const htmlTags = new Set(
  'a abbr article audio b blockquote br button caption code col colgroup dd del details div dl dt em figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i img input kbd label li main mark nav ol p picture pre s samp section small source span strong sub summary sup table tbody td th thead time tr ul var video wbr'.split(' '),
)
const svgTags = new Set('svg g path rect ellipse circle line polyline polygon title desc image defs linearGradient radialGradient stop use'.split(' '))
const commonAttrs = new Set('alt checked class colspan datetime disabled for height hidden id inputmode lang loading max maxlength min minlength open placeholder readonly role rowspan spellcheck tabindex title type value width'.split(' '))
const svgAttrs = new Set('d x x1 x2 y y1 y2 cx cy r rx ry dx dy width height points offset viewBox preserveAspectRatio transform gradientTransform gradientUnits fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-opacity stroke-dasharray stroke-dashoffset clip-rule opacity stop-color stop-opacity'.split(' '))
const styleProps = new Set(
  'align-items aspect-ratio background-color border border-color border-radius border-width color cursor display fill flex flex-basis flex-direction gap height justify-content margin margin-block margin-inline max-height max-width min-height min-width opacity padding padding-block padding-inline stroke text-align transform width'.split(' '),
)
const imageStyleProps = new Set(['background-image', 'mask-image', '--nav-item-icon-url'])
const themeProps = new Set(['--bgh', '--bgs', '--bgl', '--cm', '--tsm', '--color-primary', '--color-positive', '--color-negative'])
const linkDataAttrs = new Set(['data-url', 'data-default-search-url', 'data-title-url'])
const imageDataAttrs = new Set(['data-icon', 'data-fallback-src'])

export function rebaseURL(raw: unknown, base: URL, kind: 'link' | 'image' | 'media' = 'link'): string | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim()
  if (!value || /[\p{Cc}]/u.test(value)) return null
  if (kind === 'link' && value.startsWith('#')) return value

  let url: URL
  try {
    url = new URL(value, base)
  }
  catch {
    return null
  }
  if (url.username || url.password) return null
  if (url.protocol === 'http:' || url.protocol === 'https:') return url.href
  if (kind === 'link' && (url.protocol === 'mailto:' || url.protocol === 'tel:')) return url.href
  if (kind === 'image' && /^data:image\/(?:avif|bmp|gif|jpeg|png|svg\+xml|webp|x-icon|vnd\.microsoft\.icon)(?:;|,)/i.test(value)) {
    return value
  }
  return null
}

function imageStyle(value: string, base: URL): string | null {
  const match = /^url\(\s*(?:"([^"]*)"|'([^']*)'|([^)'"]+?))\s*\)$/i.exec(value)
  const url = match && rebaseURL(match[1] ?? match[2] ?? match[3], base, 'image')
  if (!url || /[\\\p{Cc}]/u.test(url)) return null
  return `url("${url.replaceAll('"', '%22')}")`
}

function passiveValue(value: string): boolean {
  return /^[\w\s(),.#+%*/-]+$/.test(value)
    && !/\b(?:url|src|image|image-set|expression)\s*\(/i.test(value)
    && !value.includes('/*')
}

function copyStyles(raw: string, base: URL, destination: CSSStyleDeclaration, accepts: (name: string) => boolean) {
  const parsed = document.createElement('div').style
  parsed.cssText = raw
  for (const name of Array.from(parsed)) {
    if (!accepts(name)) continue
    const rawValue = parsed.getPropertyValue(name).trim()
    const value = imageStyleProps.has(name) ? imageStyle(rawValue, base) : passiveValue(rawValue) ? rawValue : null
    if (value) destination.setProperty(name, value)
  }
}

export function applyTheme(css: string, base: URL, root: HTMLElement) {
  const declarations = /^\s*:root\s*\{([^{}]*)\}\s*$/.exec(css)?.[1]
  for (const name of themeProps) root.style.removeProperty(name)
  if (declarations) copyStyles(declarations, base, root.style, name => themeProps.has(name))
}

export function applyBackground(css: string, base: URL, body: HTMLElement) {
  const declarations = /^\s*body\s*\{([^{}]*)\}\s*$/.exec(css)?.[1]
  if (!declarations) return
  copyStyles(declarations, base, body.style, name => name === 'background-image')
  if (body.style.backgroundImage) {
    body.style.backgroundSize = 'cover'
    body.style.backgroundPosition = 'center'
    body.style.backgroundAttachment = 'fixed'
  }
}

function rebaseSrcset(value: string, base: URL): string | null {
  // A candidate URL can contain a comma, including data: URLs.
  const candidates = value.matchAll(/(?:^|[\s,]+)([^\s]+)(?:\s+(\d+(?:\.\d+)?x|[1-9]\d*w)(?=\s*,|\s*$))?/g)
  const result: string[] = []
  for (const [, raw, descriptor] of candidates) {
    const url = rebaseURL(raw?.replace(/,+$/, ''), base, 'image')
    if (url) result.push(descriptor ? `${url} ${descriptor}` : url)
  }
  return result.length ? result.join(', ') : null
}

function cleanElement(element: Element, base: URL) {
  const tag = element.localName
  const svg = element.namespaceURI === svgNamespace
  if (svg ? !svgTags.has(tag) : element.namespaceURI !== htmlNamespace || !htmlTags.has(tag)) {
    element.remove()
    return
  }

  for (const attr of Array.from(element.attributes)) {
    const { name, value } = attr
    let safe: string | null = null
    if (name === 'style') {
      element.removeAttribute(name)
      copyStyles(value, base, (element as HTMLElement | SVGElement).style, prop => prop.startsWith('--') || styleProps.has(prop) || imageStyleProps.has(prop))
      continue
    }
    if (name === 'data-widget-id' || name === 'data-restricted-targets-widget-id' || name === 'data-autocomplete-widget-id') {
      safe = asWidgetId(value)
    }
    else if (linkDataAttrs.has(name)) safe = rebaseURL(value, base)
    else if (imageDataAttrs.has(name)) safe = rebaseURL(value, base, 'image')
    else if (name === 'data-target' || (name === 'target' && tag === 'a')) safe = value === '_blank' ? value : '_self'
    else if (name === 'href' && tag === 'a') safe = rebaseURL(value, base)
    else if ((name === 'href' || name === 'xlink:href') && svg && tag === 'image') safe = rebaseURL(value, base, 'image')
    else if ((name === 'href' || name === 'xlink:href') && svg && tag === 'use' && /^#[\w-]+$/.test(value)) safe = value
    else if ((name === 'src' && tag === 'img') || (name === 'poster' && tag === 'video')) safe = rebaseURL(value, base, 'image')
    else if (name === 'src' && ['audio', 'video', 'source'].includes(tag)) safe = rebaseURL(value, base, 'media')
    else if (name === 'srcset' && ['img', 'source'].includes(tag)) safe = rebaseSrcset(value, base)
    else if (name === 'name' && tag === 'input' && value === 'column' && element.getAttribute('type') === 'radio') safe = value
    else if (name === 'type' && tag === 'input' && /^(?:file|image)$/i.test(value)) safe = 'text'
    else if (commonAttrs.has(name) || name.startsWith('aria-') || name.startsWith('data-')
      || (svg && svgAttrs.has(name) && passiveValue(value))) safe = value

    if (safe === null) element.removeAttributeNode(attr)
    else if (safe !== value) attr.value = safe
  }

  if (tag === 'a') element.setAttribute('rel', 'noopener noreferrer')
  if (tag === 'img' || tag === 'video' || tag === 'audio') element.setAttribute('referrerpolicy', 'no-referrer')
  if (tag === 'video' || tag === 'audio') element.setAttribute('controls', '')

  for (const child of Array.from(element.children)) cleanElement(child, base)
}

export function parseInertHTML(html: string): DocumentFragment {
  const template = document.createElement('template')
  template.innerHTML = html
  return template.content
}

export function cleanHTML(fragment: DocumentFragment, base: URL): DocumentFragment {
  for (const element of Array.from(fragment.children)) cleanElement(element, base)
  return fragment
}

export function renderableHTML(html: string, base: URL): DocumentFragment {
  return cleanHTML(parseInertHTML(html), base)
}
