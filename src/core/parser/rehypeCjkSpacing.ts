import type { Root, RootContent, Element } from 'hast'
const gap = /(?<=[\p{Script=Han}])(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])(?=[\p{Script=Han}])/u
export function rehypeCjkSpacing() {
  return (tree: Root) => {
    function walk(parent: Root | Element) {
      const result: RootContent[] = []
      for (const node of parent.children) {
        if (node.type === 'text') {
          node.value.split(gap).forEach((value, i) => {
            if (i)
              result.push({
                type: 'element',
                tagName: 'span',
                properties: { className: ['cjk-gap'], ariaHidden: 'true' },
                children: [],
              })
            result.push({ type: 'text', value })
          })
        } else {
          if (
            node.type === 'element' &&
            !['pre', 'kbd', 'code', 'math', 'svg'].includes(node.tagName) &&
            !String(node.properties.className).includes('katex')
          )
            walk(node)
          result.push(node)
        }
      }
      parent.children = result
    }
    walk(tree)
  }
}
