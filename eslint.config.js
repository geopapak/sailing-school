import hooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import ts from 'typescript-eslint';

const message = 'Never build HTML from text (S-006, criterion 15).';
const text = 'Text for the user belongs in content/ (S-006, criterion 10).';
const LETTER = '/[A-Za-z\\u0370-\\u03ff\\u1f00-\\u1fff]/';
const GREEK = '/[\\u0370-\\u03ff\\u1f00-\\u1fff]/';
const SPOKEN = '/^(alt|title|label|placeholder|aria-(label|description|valuetext|roledescription))$/';
const textRules = [
  `JSXText[value=${LETTER}]`,
  `JSXElement > JSXExpressionContainer > Literal[value=${LETTER}]`,
  `JSXElement > JSXExpressionContainer > TemplateLiteral > TemplateElement[value.raw=${LETTER}]`,
  `JSXAttribute[name.name=${SPOKEN}] Literal[value=${LETTER}]`,
  `JSXAttribute[name.name=${SPOKEN}] :not(MemberExpression) > TemplateLiteral > TemplateElement[value.raw=${LETTER}]`,
  `Literal[value=${GREEK}]`,
  `TemplateElement[value.raw=${GREEK}]`,
].map((selector) => ({ selector, message: text }));
const html = [
  { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message },
  { selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]', message },
];

export default defineConfig(
  { ignores: ['dist', 'dist-trial', 'design', 'e2e/.out', '.claude'] },
  ts.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: {
      ...hooks.configs.recommended.rules,
      'no-restricted-syntax': ['error', ...html, ...textRules],
      'no-restricted-imports': ['error', { paths: [{ name: 'zod', message: 'Zod checks content at build time only.' }] }],
    },
  },
  { files: ['src/**/*.test.{ts,tsx}'], rules: { 'no-restricted-syntax': ['error', ...html] } },
);
