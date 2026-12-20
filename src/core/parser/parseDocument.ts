import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import remarkFrontmatter from 'remark-frontmatter'
import remarkRehype from 'remark-rehype'
import rehypeKatex from 'rehype-katex'
import { visit } from 'unist-util-visit'
import { toHtml } from 'hast-util-to-html'
import { toString } from 'mdast-util-to-string'
import type { Root as Hast } from 'hast'
import type { RootContent } from 'mdast'
import type { Parsed, DocumentBlock, BlockType } from '../../types/document.ts'
import { getPictures, isCaption } from './pairFigures.ts'
import { extractTable } from './extractTables.ts'
import { rehypeCjkSpacing } from './rehypeCjkSpacing.ts'
const parser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkFrontmatter, ['yaml', 'toml'])
const renderer = unified()
  .use(remarkRehype)
  .use(rehypeKatex, { trust: false, throwOnError: false, maxExpand: 500, maxSize: 100 })
  .use(rehypeCjkSpacing)
const known = [
  'paragraph',
  'heading',
  'list',
  'blockquote',
  'thematicBreak',
  'code',
  'math',
  'html',
  'table',
]
const tableCaption = /^(?:表|附表|Table)\s*\d+[\s:：.\-—|｜]/i
export function parseDocument(raw: string): Parsed {
  const bom = Number(raw.startsWith('\uFEFF'))
  const nodes = parser.parse(raw.slice(bom)).children
  if (bom)
    for (const n of nodes)
      visit(n, (v) => {
        if (v.position) {
          v.position.start.offset!++
          v.position.end.offset!++
        }
      })
  // Transform only text nodes. Keep raw offsets and code fences untouched.
  for (const node of nodes) {
    if (node.type !== 'paragraph' && node.type !== 'heading') continue
    const children: import('mdast').PhrasingContent[] = []
    for (const child of node.children) {
      if (
        child.type !== 'text' ||
        !child.value.includes('[[') ||
        raw.slice(child.position?.start.offset, child.position?.end.offset).includes('\\[')
      ) {
        children.push(child)
        continue
      }
      let cursor = 0
      for (const m of child.value.matchAll(/(!?)\[\[([^\]\n|]+)(?:\|([^\]\n]*))?\]\]/g)) {
        const [whole, bang, path, alias] = m
        if (bang && !/\.(?:png|gif|webp|svg|avif|jpe?g|bmp)$/i.test(path)) continue
        if (cursor < m.index!) children.push({ type: 'text', value: child.value.slice(cursor, m.index) })
        if (bang)
          children.push({
            type: 'image',
            url: path,
            alt: alias && !/^\d+(?:x\d+)?$/.test(alias) ? alias : path,
          })
        else
          children.push({
            type: 'link',
            url: '#folio-wiki=' + encodeURIComponent(path),
            children: [{ type: 'text', value: alias || path }],
          })
        cursor = m.index! + whole.length
      }
      if (cursor < child.value.length) children.push({ type: 'text', value: child.value.slice(cursor) })
    }
    node.children = children
  }
  const definitions = nodes.filter((n) => n.type === 'definition')
  const refs = new Map(definitions.map((n) => [n.identifier, n]))
  const render = (node: RootContent) => {
    const tree = renderer.runSync({ type: 'root', children: [node, ...definitions] }) as Hast
    visit(tree, 'element', (el) => {
      if (el.tagName === 'a') {
        const href = String(el.properties.href || '')
          .trim()
          .replace(/[\u0000-\u0020]/g, '')
        if (!/^(?:https?:|mailto:|#)/i.test(href)) delete el.properties.href
        else if (!href.startsWith('#')) {
          el.properties.target = '_blank'
          el.properties.rel = ['noopener', 'noreferrer']
        }
      }
      if (el.tagName === 'img') {
        el.properties.dataSrc = el.properties.src
        delete el.properties.src
      }
    })
    return toHtml(tree)
  }
  const result: Parsed = { blocks: [], headings: [], tables: [], figures: [], words: 0 }
  const { blocks, headings, tables, figures } = result
  const counts: Record<string, number> = {}
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i],
      start = node.position!.start
    let end = node.position!.end
    let type: BlockType = known.includes(node.type)
      ? (node.type as BlockType)
      : ['yaml', 'toml'].includes(node.type)
        ? 'frontmatter'
        : 'unknown'
    const pictures = getPictures(node, refs)
    let solo =
      pictures.length > 0 &&
      (node.type === 'code' ||
        (node.type === 'html' && /^\s*<(figure|img)\b/i.test(node.value)) ||
        (node.type === 'paragraph' &&
          node.children.every(
            (c) => ['image', 'imageReference'].includes(c.type) || (c.type === 'text' && !c.value.trim()),
          )))
    if (
      pictures.length === 1 &&
      node.type === 'paragraph' &&
      node.children[0]?.type === 'image' &&
      node.children[1]?.type === 'text' &&
      node.children[1].value.startsWith('\n')
    ) {
      const cap = toString(node.children.slice(1)).trim()
      if (
        isCaption({ type: 'paragraph', children: [{ type: 'text', value: cap }] }) ||
        node.children[2]?.type === 'emphasis'
      ) {
        solo = true
        Object.assign(pictures[0], { caption: cap, captionSource: 'adjacent_line' })
      }
    }
    if (solo) {
      type = 'figure'
      if (
        pictures.length === 1 &&
        !['figcaption', 'adjacent_line'].includes(pictures[0].captionSource) &&
        isCaption(nodes[i + 1])
      ) {
        const caption = nodes[++i]
        end = caption.position!.end
        Object.assign(pictures[0], { caption: toString(caption), captionSource: 'adjacent_line' })
      }
    }
    const id = type + '-' + (counts[type] = (counts[type] || 0) + 1)
    const position = {
      startLine: start.line,
      endLine: end.line,
      startOffset: start.offset!,
      endOffset: end.offset!,
    }
    const block: DocumentBlock = {
      id,
      type,
      position,
      rawMarkdown: raw.slice(start.offset, end.offset),
      astNode: node,
    }
    for (const picture of pictures)
      figures.push({ ...picture, blockId: id, id: 'f' + (figures.length + 1), index: figures.length + 1 })
    if (node.type === 'heading') {
      block.depth = node.depth
      if (node.depth <= 4) headings.push({ depth: node.depth, text: toString(node), blockId: id })
    }
    if (node.type === 'table') {
      const prev = nodes[i - 1],
        s = toString(prev)
      tables.push(
        extractTable(
          raw,
          node,
          id,
          tableCaption.test(s) ? s : headings.at(-1)?.text || '表 ' + (tables.length + 1),
          tables.length + 1,
          render,
        ),
      )
    } else if (node.type === 'code') {
      block.data = node.value
      block.lang = node.lang || 'text'
      block.meta = node.meta || ''
    } else if (type !== 'figure' && type !== 'frontmatter' && type !== 'unknown' && type !== 'html') {
      block.html = render(node)
      if (node.type === 'blockquote') {
        const pattern = /^<blockquote>\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i
        block.callout = block.html.match(pattern)?.[1].toUpperCase()
        if (block.callout) block.html = block.html.replace(pattern, '<blockquote><p>')
      }
    }
    blocks.push(block)
    if (!['frontmatter', 'html', 'unknown'].includes(type))
      result.words += toString(node).match(/\p{Script=Han}|[A-Za-z0-9_]+/gu)?.length ?? 0
  }
  return result
}
