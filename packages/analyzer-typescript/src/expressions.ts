import { type Decorator, type Expression, Node, type ObjectLiteralExpression } from 'ts-morph';

export function decoratorNamed(
  node: Node & { getDecorators(): readonly Decorator[] },
  name: string,
): Decorator | undefined {
  return node.getDecorators().find((decorator) => decorator.getName() === name);
}

export function decoratorStringArgument(decorator: Decorator): string | undefined {
  const argument = decorator.getArguments()[0];
  return argument ? literalText(argument) : undefined;
}

export function decoratorObject(decorator: Decorator): ObjectLiteralExpression | undefined {
  const argument = decorator.getArguments()[0];
  return argument && Node.isObjectLiteralExpression(argument) ? argument : undefined;
}

export function propertyInitializer(
  object: ObjectLiteralExpression,
  name: string,
): Expression | undefined {
  const property = object.getProperty(name);
  if (!property || !Node.isPropertyAssignment(property)) return undefined;
  return property.getInitializer();
}

export function referencedNames(expression: Expression | undefined): readonly string[] {
  if (!expression) return [];
  if (Node.isArrayLiteralExpression(expression)) {
    return expression
      .getElements()
      .flatMap((element) => (Node.isExpression(element) ? referencedNames(element) : []));
  }
  if (Node.isIdentifier(expression)) return [expression.getText()];
  if (Node.isPropertyAccessExpression(expression)) return [expression.getName()];
  if (Node.isCallExpression(expression) && expression.getExpression().getText() === 'forwardRef') {
    const callback = expression.getArguments()[0];
    if (callback && Node.isArrowFunction(callback)) {
      const body = callback.getBody();
      return Node.isExpression(body) ? referencedNames(body) : [];
    }
  }
  if (Node.isObjectLiteralExpression(expression)) {
    return ['useClass', 'useExisting']
      .flatMap((name) => referencedNames(propertyInitializer(expression, name)))
      .filter((name, index, values) => values.indexOf(name) === index);
  }
  return [];
}

export function literalText(node: Node): string | undefined {
  if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) {
    return node.getLiteralText();
  }
  return undefined;
}
