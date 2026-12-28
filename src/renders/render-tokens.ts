import { ExternalHyperlink, FootnoteReferenceRun, ImageRun, ParagraphChild, TextRun } from 'docx'
import { decodeHTMLStrict } from 'entities'

import { MarkdownDocx } from '../MarkdownDocx'
import { classes } from '../styles'
import { IInlineToken, ITextAttr } from '../types'
import { renderImage } from './render-image'
import { renderText } from './render-text'

export function renderTokens(render: MarkdownDocx, tokens: IInlineToken[], attr: ITextAttr = {}): ParagraphChild[] {
  const children: ParagraphChild[] = []

  for (const token of tokens) {
    const child = flatInlineToken(render, token, attr)
    if (Array.isArray(child)) {
      children.push(...child)
    } else if (child) {
      children.push(child)
    } else if (child == null) {
      console.warn(`Inline token is empty: ${token.type}`)
    }
  }

  return children
}

function decodeCharacterReferences(text: string): string {
  // CommonMark limits decimal references to 7 digits and hexadecimal ones to 6.
  return text.replace(/&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]*);/g, reference => {
    const value = decodeHTMLStrict(reference)
    // These characters cannot appear in the XML inside a DOCX file.
    return /[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/.test(value) ? '\uFFFD' : value
  })
}

function flatInlineToken(render: MarkdownDocx, token: IInlineToken, attr: ITextAttr): ParagraphChild | ParagraphChild[] | false | null {
  switch (token.type) {
    case 'escape':
      return renderText(render, token.text, attr)
    case 'html': // tag
      if (render.ignoreHtml) {
        return false
      }
      return renderText(render, token.text, { ...attr, html: true, style: classes.Tag })
    case 'link':
      return new ExternalHyperlink({
        children: renderTokens(
          render,
          token.tokens as IInlineToken[],
          { ...attr, link: true, style: classes.Link }
        ),
        link: token.href,
      })
    case 'em':
      return renderTokens(
        render,
        token.tokens as IInlineToken[],
        { ...attr, em: true, style: classes.Em }
      )
    case 'strong':
      return renderTokens(
        render,
        token.tokens as IInlineToken[],
        { ...attr, strong: true, style: classes.Strong }
      )
    case 'codespan':
      return renderText(
        render,
        token.text,
        { ...attr, codespan: true, style: classes.Codespan }
      )
    case 'br':
      return renderText(
        render,
        '',
        { break: 1, br: true, style: classes.Br }
      )
    case 'del':
      return renderTokens(
        render,
        token.tokens as IInlineToken[],
        { ...attr, del: true, style: classes.Del }
      )
    case 'text':
      if (token.tokens?.length) {
        return renderTokens(render, token.tokens as IInlineToken[], attr)
      }
      return renderText(render, decodeCharacterReferences(token.text), attr)
    case 'image':
      return renderImage(render, token, attr)
    default:
      return render.useInlineRender(token, attr)
  }
}
