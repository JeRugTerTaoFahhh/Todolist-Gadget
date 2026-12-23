/** Stands in for Scriptable. Anything its documentation does not list throws. */
const STYLE = {
  text: ['font', 'textColor', 'lineLimit', 'minimumScaleFactor'],
  image: ['imageSize', 'tintColor'],
  stack: ['size'],
  widget: ['backgroundColor', 'refreshAfterDate', 'url', 'addAccessoryWidgetBackground'],
  spacer: [],
}
type Kind = keyof typeof STYLE
export type Element = {
  kind: Kind; kids: Element[]; text?: string; image?: unknown; length?: number | null
  vertical?: boolean; align?: string; padding?: number[]; action?: { title: string; id: string }; [style: string]: unknown
}

function element(kind: Kind, data: Partial<Element> = {}): Element {
  const node: Element = { kind, kids: [], ...data }
  const add = (kid: Element) => { node.kids.push(kid.raw as Element); return kid }
  const align = (value: string) => () => { node.align = value }
  const container = {
    raw: node,
    addText: (text: unknown) => {
      if (typeof text !== 'string') throw new Error(`addText got ${String(text)}`)
      return add(element('text', { text }))
    },
    addImage: (image: unknown) => {
      if (!image) throw new Error('addImage got no image')
      return add(element('image', { image }))
    },
    addStack: () => add(element('stack')),
    addSpacer: (length: number | null = null) => add(element('spacer', { length })),
    setPadding: (...padding: number[]) => { node.padding = padding },
  }
  const methods: Record<string, unknown> = {
    text: { raw: node, centerAlignText: align('center') },
    image: { raw: node }, spacer: { raw: node },
    widget: { ...container, ...Object.fromEntries(['Small', 'Medium', 'Large', 'AccessoryRectangular'].map((size) => [`present${size}`, async () => {}])) },
    stack: {
      ...container,
      layoutVertically: () => { node.vertical = true },
      centerAlignContent: align('center'), bottomAlignContent: align('bottom'),
      setAction: (title: string, { id }: { id: string }) => {
        if (!id) throw new Error('setAction needs an id')
        node.action = { title, id }
      },
    },
  }[kind] as Record<string, unknown>
  return new Proxy(node, {
    get: (target, key) => key in target ? target[key as string] : methods[key as string] ?? (() => { throw new Error(`${kind}.${String(key)} is not documented`) })(),
    set: (target, key, value) => {
      if (!(STYLE[kind] as string[]).includes(key as string)) throw new Error(`${kind}.${String(key)} cannot be set`)
      target[key as string] = value
      return true
    },
  })
}

export function flatten(node: Element): Element[] {
  return [node, ...node.kids.flatMap(flatten)]
}

type Reply = { status: number; json(): Promise<unknown> }
type Send = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<Reply>
export type Run = { family?: string | null; action?: string; query?: Record<string, string>; answers?: { choice: number; text?: string }[] }

const font = (weight: number) => (size: number) => ({ size, weight })

export function createScriptable(send: Send, screenHeight = 844) {
  const device = { files: new Map<string, string>(), keychain: new Map<string, string>(), clipboard: null as string | null }

  const globals = ({ family = null, action, query = {}, answers = [] }: Run) => {
    const shown: { widget: Element | null; alerts: string[] } = { widget: null, alerts: [] }
    class Color {
      hex: string
      constructor(hex: string, readonly alpha = 1) {
        if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`bad color ${hex}`)
        this.hex = hex
      }
      static white = () => new Color('#ffffff')
      static dynamic = (light: Color, dark: Color) => ({ light: light.hex, dark: dark.hex })
    }
    class Size { constructor(readonly width: number, readonly height: number) {} }
    class Point {
      constructor(readonly x: number, readonly y: number) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('bad point')
      }
    }
    class Rect { constructor(readonly x: number, readonly y: number, readonly width: number, readonly height: number) {} }
    class Path {
      d = ''
      move({ x, y }: Point) { this.d += `M${x} ${y}` }
      addLine({ x, y }: Point) { this.d += `L${x} ${y}` }
      addCurve(to: Point, a: Point, b: Point) { this.d += `C${a.x} ${a.y} ${b.x} ${b.y} ${to.x} ${to.y}` }
      addQuadCurve(to: Point, control: Point) { this.d += `Q${control.x} ${control.y} ${to.x} ${to.y}` }
      closeSubpath() { this.d += 'Z' }
      addRoundedRect({ x, y, width, height }: Rect, r: number) {
        this.d += `M${x + r} ${y}h${width - 2 * r}a${r} ${r} 0 0 1 0 ${2 * r}h${2 * r - width}a${r} ${r} 0 0 1 0 ${-2 * r}Z`
        if (height !== 2 * r) throw new Error('only drawn as a capsule here')
      }
    }
    class DrawContext {
      size = new Size(0, 0)
      opaque = true
      respectScreenScale = false
      private shapes = ''
      private path = ''
      private fillColor = ''
      private strokeColor = ''
      private lineWidth = 1
      setFillColor(color: Color) { this.fillColor = color.alpha === 1 ? color.hex : `${color.hex}" fill-opacity="${color.alpha}` }
      setStrokeColor(color: Color) { this.strokeColor = color.hex }
      setLineWidth(width: number) { this.lineWidth = width }
      addPath(path: Path) { this.path = path.d }
      fillPath() { this.shapes += `<path d="${this.path}" fill="${this.fillColor}"/>` }
      strokePath() { this.shapes += `<path d="${this.path}" fill="none" stroke="${this.strokeColor}" stroke-width="${this.lineWidth}"/>` }
      fillEllipse({ x, y, width, height }: Rect) { this.shapes += `<ellipse cx="${x + width / 2}" cy="${y + height / 2}" rx="${width / 2}" ry="${height / 2}" fill="${this.fillColor}"/>` }
      fillRect({ x, y, width, height }: Rect) { this.shapes += `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${this.fillColor}"/>` }
      getImage() { return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${this.size.width} ${this.size.height}">${this.shapes}</svg>`, pieces: this.shapes.split('fill="#').length - 1 } }
    }
    class ScriptableAlert {
      title = ''
      message = ''
      private fields: string[] = []
      addAction() {}
      addCancelAction() {}
      addSecureTextField(_: string, text: string) { this.fields.push(text) }
      textFieldValue(index: number) { return this.fields[index] }
      async presentAlert() {
        shown.alerts.push(`${this.title}: ${this.message}`)
        const answer = answers.shift()
        if (answer?.text !== undefined) this.fields[0] = answer.text
        return answer?.choice ?? -1
      }
      presentSheet() { return this.presentAlert() }
    }
    class ScriptableRequest {
      method = 'GET'
      headers: Record<string, string> = {}
      body?: string
      timeoutInterval = 60
      response = { statusCode: 0 }
      constructor(readonly url: string) {}
      async loadJSON() {
        const reply = await send(this.url, { method: this.method, headers: this.headers, body: this.body })
        this.response = { statusCode: reply.status }
        return reply.json()
      }
    }
    class DateFormatter {
      dateFormat = ''
      string(date: Date) { return new Date(date.getTime() + 7 * 3600_000).toISOString().slice(11, 16) }
    }
    const stubs = {
      Color, Size, Point, Rect, Path, DrawContext, Alert: ScriptableAlert, Request: ScriptableRequest, DateFormatter,
      ListWidget: function () { return element('widget') },
      Font: { mediumRoundedSystemFont: font(500), boldRoundedSystemFont: font(700) },
      SFSymbol: { named: (symbol: string) => ({ image: { symbol } }) },
      Device: { screenSize: () => new Size(390, screenHeight) },
      FileManager: {
        local: () => ({
          documentsDirectory: () => '/documents', joinPath: (a: string, b: string) => `${a}/${b}`,
          fileExists: (path: string) => device.files.has(path), readString: (path: string) => device.files.get(path),
          writeString: (path: string, text: string) => { device.files.set(path, text) },
        }),
      },
      Keychain: {
        contains: (key: string) => device.keychain.has(key), get: (key: string) => device.keychain.get(key),
        set: (key: string, value: string) => { device.keychain.set(key, value) }, remove: (key: string) => { device.keychain.delete(key) },
      },
      Pasteboard: { paste: () => device.clipboard, copy: (text: string) => { device.clipboard = text } },
      config: { runsInWidget: family !== null, widgetFamily: family },
      args: { widgetAction: action === undefined ? null : { id: action }, widgetParameter: null, queryParameters: query },
      Script: { setWidget: (widget: Element) => { shown.widget = widget.raw as Element }, complete() {} },
    }
    return { stubs, shown }
  }
  return { device, globals }
}
