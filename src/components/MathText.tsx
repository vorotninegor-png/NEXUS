import katex from 'katex';
import { math, normalize } from '../math/engine';
export function toTex(expression: string) {
  try {
    const s = normalize(expression);
    return s
      .split(/(?<![<>])=(?!=)/)
      .map((part) => math.parse(part).toTex({ parenthesis: 'auto', implicit: 'hide' }))
      .join('=');
  } catch {
    return expression.replace(/\*/g, '\\cdot ').replace(/²/g, '^2').replace(/³/g, '^3');
  }
}
export function MathText({ text, tex = false }: { text: string; tex?: boolean }) {
  let html: string;
  try {
    html = katex.renderToString(tex ? text : toTex(text), {
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    html = '';
  }
  return html ? (
    <span className="math-text" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <span>{text}</span>
  );
}
