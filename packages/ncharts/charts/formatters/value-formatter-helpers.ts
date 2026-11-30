export type ValueFormatterTransform = (y: number) => number;

/**
 * Compiles a `valueFormatterTransformExpression` such as `(y) => 1700000000000 + y * 60000` into a function.
 *
 * The source is parsed by a small arithmetic interpreter rather than evaluated as JavaScript, so that it also runs
 * where there is no JavaScript engine. Accepted forms: `y => expr`, `(y) => expr`, `(y) => { return expr; }` and
 * `function (y) { return expr; }`, where `expr` uses numbers, the parameter, `+ - * / % **`, comparisons, `! && ||`,
 * `?:`, parentheses and `Math` functions/constants. Anything else is reported and yields `undefined`.
 */
export function compileValueFormatterTransform(src?: string): ValueFormatterTransform | undefined {
  if (!src?.trim()) return undefined;

  let body: Expr;
  try {
    body = new Parser(src).parseTransform();
  } catch (err) {
    console.error('Invalid valueFormatterTransformExpression:', src, err);
    return undefined;
  }

  if (typeOf(body) !== 'number') {
    console.error('valueFormatterTransformExpression must map number -> finite number:', src);
    return undefined;
  }

  const fn = (y: number): number => evalNumber(body, y);
  if (!Number.isFinite(fn(1))) {
    console.error('valueFormatterTransformExpression must map number -> finite number:', src);
    return undefined;
  }
  return fn;
}

type MathFn = 'abs' | 'acos' | 'asin' | 'atan' | 'atan2' | 'cbrt' | 'ceil' | 'cos' | 'cosh' | 'exp' | 'expm1' | 'floor' | 'fround' | 'hypot' | 'log' | 'log1p' | 'log10' | 'log2' | 'max' | 'min' | 'pow' | 'round' | 'sign' | 'sin' | 'sinh' | 'sqrt' | 'tan' | 'tanh' | 'trunc';

type BinaryOp = '+' | '-' | '*' | '/' | '%' | '**' | '<' | '<=' | '>' | '>=' | '==' | '!=' | '===' | '!==';

type ValueType = 'number' | 'boolean';

type Expr = { kind: 'number'; value: number } | { kind: 'param' } | { kind: 'negate'; operand: Expr } | { kind: 'not'; operand: Expr } | { kind: 'binary'; op: BinaryOp; left: Expr; right: Expr; type: ValueType } | { kind: 'logical'; op: '&&' | '||'; left: Expr; right: Expr; type: ValueType } | { kind: 'conditional'; test: Expr; whenTrue: Expr; whenFalse: Expr; type: ValueType } | { kind: 'call'; fn: MathFn; args: Expr[] };

type TokenKind = 'number' | 'identifier' | 'punct' | 'end';

interface Token {
  kind: TokenKind;
  text: string;
  value: number;
  pos: number;
}

const PUNCTUATORS = ['===', '!==', '**', '=>', '<=', '>=', '==', '!=', '&&', '||', '+', '-', '*', '/', '%', '<', '>', '!', '?', ':', '(', ')', '{', '}', ';', ',', '.'];

function isDigit(c: string): boolean {
  return c >= '0' && c <= '9';
}

function isIdentStart(c: string): boolean {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$';
}

function isIdentPart(c: string): boolean {
  return isIdentStart(c) || isDigit(c);
}

function isSpace(c: string): boolean {
  return c === ' ' || c === '\t' || c === '\n' || c === '\r';
}

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src.charAt(i);
    if (isSpace(c)) {
      i++;
      continue;
    }
    const start = i;
    if (isDigit(c) || (c === '.' && isDigit(src.charAt(i + 1)))) {
      let digits = '';
      while (isDigit(src.charAt(i)) || src.charAt(i) === '_') {
        if (src.charAt(i) !== '_') digits += src.charAt(i);
        i++;
      }
      if (src.charAt(i) === '.') {
        digits += '.';
        i++;
        while (isDigit(src.charAt(i)) || src.charAt(i) === '_') {
          if (src.charAt(i) !== '_') digits += src.charAt(i);
          i++;
        }
      }
      if (src.charAt(i) === 'e' || src.charAt(i) === 'E') {
        digits += 'e';
        i++;
        if (src.charAt(i) === '+' || src.charAt(i) === '-') {
          digits += src.charAt(i);
          i++;
        }
        if (!isDigit(src.charAt(i))) throw new Error(`malformed number at ${start}`);
        while (isDigit(src.charAt(i))) {
          digits += src.charAt(i);
          i++;
        }
      }
      if (isIdentPart(src.charAt(i))) throw new Error(`malformed number at ${start}`);
      tokens.push({ kind: 'number', text: src.substring(start, i), value: parseFloat(digits), pos: start });
      continue;
    }
    if (isIdentStart(c)) {
      while (isIdentPart(src.charAt(i))) i++;
      tokens.push({ kind: 'identifier', text: src.substring(start, i), value: 0, pos: start });
      continue;
    }
    const punct = PUNCTUATORS.find((p) => src.startsWith(p, i));
    if (!punct) throw new Error(`unexpected '${c}' at ${i}`);
    i += punct.length;
    tokens.push({ kind: 'punct', text: punct, value: 0, pos: start });
  }
  tokens.push({ kind: 'end', text: '', value: 0, pos: src.length });
  return tokens;
}

class Parser {
  private tokens: Token[];
  private index = 0;
  private param = '';

  constructor(src: string) {
    this.tokens = tokenize(src);
  }

  parseTransform(): Expr {
    const body = this.parseFunction();
    this.expectEnd();
    return body;
  }

  private parseFunction(): Expr {
    if (this.isIdentifier('function')) {
      this.index++;
      if (this.peek().kind === 'identifier') this.index++;
      this.expect('(');
      this.param = this.expectIdentifier();
      this.expect(')');
      return this.parseBlockBody();
    }
    if (this.peek().kind === 'identifier' && this.peekAt(1).text === '=>') {
      this.param = this.expectIdentifier();
      this.index++;
      return this.parseArrowBody();
    }
    if (this.isPunct('(') && this.peekAt(1).kind === 'identifier' && this.peekAt(2).text === ')' && this.peekAt(3).text === '=>') {
      this.index++;
      this.param = this.expectIdentifier();
      this.index += 2;
      return this.parseArrowBody();
    }
    if (this.isPunct('(')) {
      this.index++;
      const body = this.parseFunction();
      this.expect(')');
      return body;
    }
    throw new Error('expected a function of one parameter, e.g. (y) => y * 2');
  }

  private parseArrowBody(): Expr {
    return this.isPunct('{') ? this.parseBlockBody() : this.parseExpression();
  }

  private parseBlockBody(): Expr {
    this.expect('{');
    if (!this.isIdentifier('return')) throw new Error(`expected 'return' at ${this.peek().pos}`);
    this.index++;
    const body = this.parseExpression();
    if (this.isPunct(';')) this.index++;
    this.expect('}');
    return body;
  }

  private parseExpression(): Expr {
    const test = this.parseLogical(0);
    if (!this.isPunct('?')) return test;
    this.index++;
    const whenTrue = this.parseExpression();
    this.expect(':');
    const whenFalse = this.parseExpression();
    const type = typeOf(whenTrue);
    if (typeOf(whenFalse) !== type) throw new Error('both branches of ?: must have the same type');
    return { kind: 'conditional', test, whenTrue, whenFalse, type };
  }

  // Levels from loosest to tightest binding; each is left-associative.
  private static readonly LEVELS: string[][] = [['||'], ['&&'], ['==', '!=', '===', '!=='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%']];

  private parseLogical(level: number): Expr {
    if (level === Parser.LEVELS.length) return this.parseExponent();
    let left = this.parseLogical(level + 1);
    while (this.peek().kind === 'punct' && Parser.LEVELS[level].indexOf(this.peek().text) >= 0) {
      const op = this.peek().text;
      this.index++;
      const right = this.parseLogical(level + 1);
      left = makeBinary(op, left, right);
    }
    return left;
  }

  private parseExponent(): Expr {
    if (this.isPunct('-') || this.isPunct('+') || this.isPunct('!')) {
      const unary = this.parseUnary();
      if (this.isPunct('**')) throw new Error('parenthesize a unary operand of **');
      return unary;
    }
    const base = this.parsePrimary();
    if (!this.isPunct('**')) return base;
    this.index++;
    return makeBinary('**', base, this.parseExponent());
  }

  private parseUnary(): Expr {
    const op = this.peek().text;
    this.index++;
    const operand = this.isPunct('-') || this.isPunct('+') || this.isPunct('!') ? this.parseUnary() : this.parsePrimary();
    if (op === '!') return { kind: 'not', operand };
    requireNumber(operand, op);
    return op === '-' ? { kind: 'negate', operand } : operand;
  }

  private parsePrimary(): Expr {
    const tok = this.peek();
    if (tok.kind === 'number') {
      this.index++;
      return { kind: 'number', value: tok.value };
    }
    if (this.isPunct('(')) {
      this.index++;
      const inner = this.parseExpression();
      this.expect(')');
      return inner;
    }
    if (tok.kind === 'identifier') {
      this.index++;
      if (tok.text === this.param) return { kind: 'param' };
      if (tok.text === 'Math') return this.parseMath();
      throw new Error(`unknown identifier '${tok.text}' at ${tok.pos}`);
    }
    throw new Error(tok.kind === 'end' ? 'unexpected end of expression' : `unexpected '${tok.text}' at ${tok.pos}`);
  }

  private parseMath(): Expr {
    this.expect('.');
    const name = this.expectIdentifier();
    const constant = mathConstant(name);
    if (constant !== undefined) return { kind: 'number', value: constant };
    const fn = mathFunction(name);
    if (!fn) throw new Error(`Math.${name} is not supported`);
    this.expect('(');
    const args: Expr[] = [];
    while (!this.isPunct(')')) {
      if (args.length > 0) this.expect(',');
      const arg = this.parseExpression();
      requireNumber(arg, `Math.${name}`);
      args.push(arg);
    }
    this.expect(')');
    const arity = mathArity(fn);
    if (args.length < arity[0] || (arity[1] >= 0 && args.length > arity[1])) throw new Error(`wrong number of arguments to Math.${name}`);
    return { kind: 'call', fn, args };
  }

  private peek(): Token {
    return this.tokens[this.index];
  }

  private peekAt(offset: number): Token {
    return this.tokens[Math.min(this.index + offset, this.tokens.length - 1)];
  }

  private isPunct(text: string): boolean {
    const tok = this.peek();
    return tok.kind === 'punct' && tok.text === text;
  }

  private isIdentifier(text: string): boolean {
    const tok = this.peek();
    return tok.kind === 'identifier' && tok.text === text;
  }

  private expect(text: string): void {
    if (!this.isPunct(text)) {
      const tok = this.peek();
      throw new Error(`expected '${text}' at ${tok.pos}${tok.kind === 'end' ? ' (end of input)' : `, found '${tok.text}'`}`);
    }
    this.index++;
  }

  private expectIdentifier(): string {
    const tok = this.peek();
    if (tok.kind !== 'identifier') throw new Error(`expected a name at ${tok.pos}`);
    this.index++;
    return tok.text;
  }

  private expectEnd(): void {
    const tok = this.peek();
    if (tok.kind !== 'end') throw new Error(`unexpected '${tok.text}' at ${tok.pos}`);
  }
}

function typeOf(e: Expr): ValueType {
  switch (e.kind) {
    case 'number':
    case 'param':
    case 'negate':
    case 'call':
      return 'number';
    case 'not':
      return 'boolean';
    case 'binary':
    case 'logical':
    case 'conditional':
      return e.type;
  }
}

function requireNumber(e: Expr, context: string): void {
  if (typeOf(e) !== 'number') throw new Error(`'${context}' needs a number operand`);
}

function makeBinary(op: string, left: Expr, right: Expr): Expr {
  switch (op) {
    case '&&':
    case '||': {
      const type = typeOf(left);
      if (typeOf(right) !== type) throw new Error(`both operands of ${op} must have the same type`);
      return { kind: 'logical', op, left, right, type };
    }
    case '==':
    case '!=':
    case '===':
    case '!==':
      if (typeOf(left) !== typeOf(right)) throw new Error(`both operands of ${op} must have the same type`);
      return { kind: 'binary', op, left, right, type: 'boolean' };
    case '<':
    case '<=':
    case '>':
    case '>=':
      requireNumber(left, op);
      requireNumber(right, op);
      return { kind: 'binary', op, left, right, type: 'boolean' };
    case '+':
    case '-':
    case '*':
    case '/':
    case '%':
    case '**':
      requireNumber(left, op);
      requireNumber(right, op);
      return { kind: 'binary', op, left, right, type: 'number' };
  }
  throw new Error(`unsupported operator '${op}'`);
}

function truthy(n: number): boolean {
  return n !== 0 && !Number.isNaN(n);
}

function testOf(e: Expr, y: number): boolean {
  return typeOf(e) === 'number' ? truthy(evalNumber(e, y)) : evalBoolean(e, y);
}

function evalNumber(e: Expr, y: number): number {
  switch (e.kind) {
    case 'number':
      return e.value;
    case 'param':
      return y;
    case 'negate':
      return -evalNumber(e.operand, y);
    case 'binary':
      return arithmetic(e.op, evalNumber(e.left, y), evalNumber(e.right, y));
    case 'logical': {
      const a = evalNumber(e.left, y);
      if (e.op === '&&') return truthy(a) ? evalNumber(e.right, y) : a;
      return truthy(a) ? a : evalNumber(e.right, y);
    }
    case 'conditional':
      return testOf(e.test, y) ? evalNumber(e.whenTrue, y) : evalNumber(e.whenFalse, y);
    case 'call':
      return callMath(
        e.fn,
        e.args.map((arg) => evalNumber(arg, y)),
      );
  }
  throw new Error('expression does not produce a number');
}

function evalBoolean(e: Expr, y: number): boolean {
  switch (e.kind) {
    case 'not':
      return !testOf(e.operand, y);
    case 'binary': {
      if (typeOf(e.left) === 'boolean') {
        const p = evalBoolean(e.left, y);
        const q = evalBoolean(e.right, y);
        return e.op === '==' || e.op === '===' ? p === q : p !== q;
      }
      return compare(e.op, evalNumber(e.left, y), evalNumber(e.right, y));
    }
    case 'logical': {
      const p = evalBoolean(e.left, y);
      return e.op === '&&' ? p && evalBoolean(e.right, y) : p || evalBoolean(e.right, y);
    }
    case 'conditional':
      return testOf(e.test, y) ? evalBoolean(e.whenTrue, y) : evalBoolean(e.whenFalse, y);
  }
  throw new Error('expression does not produce a boolean');
}

// Switching on a parameter rather than on `e.op` keeps the generated Swift parseable.
function arithmetic(op: BinaryOp, a: number, b: number): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return a / b;
    case '%':
      return a % b;
    case '**':
      return Math.pow(a, b);
  }
  throw new Error(`'${op}' is not arithmetic`);
}

function compare(op: BinaryOp, a: number, b: number): boolean {
  switch (op) {
    case '<':
      return a < b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '>=':
      return a >= b;
    case '==':
    case '===':
      return a === b;
    case '!=':
    case '!==':
      return a !== b;
  }
  throw new Error(`'${op}' is not a comparison`);
}

function mathConstant(name: string): number | undefined {
  switch (name) {
    case 'PI':
      return Math.PI;
    case 'E':
      return Math.E;
    case 'LN2':
      return Math.LN2;
    case 'LN10':
      return Math.LN10;
    case 'LOG2E':
      return Math.LOG2E;
    case 'LOG10E':
      return Math.LOG10E;
    case 'SQRT2':
      return Math.SQRT2;
    case 'SQRT1_2':
      return Math.SQRT1_2;
  }
  return undefined;
}

function mathFunction(name: string): MathFn | undefined {
  switch (name) {
    case 'abs':
    case 'acos':
    case 'asin':
    case 'atan':
    case 'atan2':
    case 'cbrt':
    case 'ceil':
    case 'cos':
    case 'cosh':
    case 'exp':
    case 'expm1':
    case 'floor':
    case 'fround':
    case 'hypot':
    case 'log':
    case 'log1p':
    case 'log10':
    case 'log2':
    case 'max':
    case 'min':
    case 'pow':
    case 'round':
    case 'sign':
    case 'sin':
    case 'sinh':
    case 'sqrt':
    case 'tan':
    case 'tanh':
    case 'trunc':
      return name;
  }
  return undefined;
}

/** [minimum, maximum] argument count; -1 means unbounded. */
function mathArity(fn: MathFn): [number, number] {
  switch (fn) {
    case 'min':
    case 'max':
      return [0, -1];
    case 'atan2':
    case 'hypot':
    case 'pow':
      return [2, 2];
    default:
      return [1, 1];
  }
}

function callMath(fn: MathFn, a: number[]): number {
  switch (fn) {
    case 'abs':
      return Math.abs(a[0]);
    case 'acos':
      return Math.acos(a[0]);
    case 'asin':
      return Math.asin(a[0]);
    case 'atan':
      return Math.atan(a[0]);
    case 'atan2':
      return Math.atan2(a[0], a[1]);
    case 'cbrt':
      return Math.cbrt(a[0]);
    case 'ceil':
      return Math.ceil(a[0]);
    case 'cos':
      return Math.cos(a[0]);
    case 'cosh':
      return Math.cosh(a[0]);
    case 'exp':
      return Math.exp(a[0]);
    case 'expm1':
      return Math.expm1(a[0]);
    case 'floor':
      return Math.floor(a[0]);
    case 'fround':
      return Math.fround(a[0]);
    case 'hypot':
      return Math.hypot(a[0], a[1]);
    case 'log':
      return Math.log(a[0]);
    case 'log1p':
      return Math.log1p(a[0]);
    case 'log10':
      return Math.log10(a[0]);
    case 'log2':
      return Math.log2(a[0]);
    case 'max':
      return a.reduce((m, v) => (Number.isNaN(m) || Number.isNaN(v) ? NaN : v > m ? v : m), -Infinity);
    case 'min':
      return a.reduce((m, v) => (Number.isNaN(m) || Number.isNaN(v) ? NaN : v < m ? v : m), Infinity);
    case 'pow':
      return Math.pow(a[0], a[1]);
    case 'round':
      return Math.round(a[0]);
    case 'sign':
      return Math.sign(a[0]);
    case 'sin':
      return Math.sin(a[0]);
    case 'sinh':
      return Math.sinh(a[0]);
    case 'sqrt':
      return Math.sqrt(a[0]);
    case 'tan':
      return Math.tan(a[0]);
    case 'tanh':
      return Math.tanh(a[0]);
    case 'trunc':
      return Math.trunc(a[0]);
  }
}
