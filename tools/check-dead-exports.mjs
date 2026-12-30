import ts from 'typescript'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const root = process.cwd()
const DYNAMIC_EXPORTS = new Set(['apply', 'name', 'inject'])
const LOADER_FILES = new Set([
  'source/memory-local/src/apply.ts',
  'source/memory-inject/src/apply.ts',
  'source/tool-memory/src/apply.ts',
  'source/memory-plugin/src/index.ts',
  'source/memory-panel/lib/index.js',
])

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    const stat = statSync(path)
    if (stat.isDirectory()) {
      walk(path, out)
      continue
    }
    if (path.includes('/memory-panel/vendor/')) continue
    if (path.endsWith('.ts') && !path.endsWith('.d.ts')) out.push(path)
    else if (path.endsWith('.js')) out.push(path)
  }
  return out
}

const files = walk(join(root, 'source'))
function walkTools(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    const stat = statSync(path)
    if (stat.isDirectory()) {
      walkTools(path, out)
      continue
    }
    if (path.endsWith('.ts') || path.endsWith('.js') || path.endsWith('.mjs')) out.push(path)
  }
  return out
}
files.push(...walkTools(join(root, 'tools')))
const program = ts.createProgram(files, {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  allowImportingTsExtensions: true,
  allowJs: true,
  checkJs: false,
  noEmit: true,
  skipLibCheck: true,
  strict: false,
  baseUrl: root,
  paths: { 'dsh-memory': ['./types/dsh-memory.d.ts'] },
  types: ['node'],
})
const checker = program.getTypeChecker()

const exportsList = []
for (const sourceFile of program.getSourceFiles()) {
  if (sourceFile.isDeclarationFile) continue
  const file = relative(root, sourceFile.fileName)
  if (!file.startsWith('source/')) continue
  const moduleSymbol = checker.getSymbolAtLocation(sourceFile)
  if (!moduleSymbol) continue
  for (const symbol of checker.getExportsOfModule(moduleSymbol))
    exportsList.push({ file, name: symbol.getName(), symbol })
}

const refs = new Map()
function bump(symbol) {
  if (symbol) refs.set(symbol, (refs.get(symbol) || 0) + 1)
}
function targetOf(symbol) {
  if (symbol && (symbol.flags & ts.SymbolFlags.Alias)) {
    try {
      return checker.getAliasedSymbol(symbol)
    }
    catch {
      return symbol
    }
  }
  return symbol
}
function isDeclarationName(node, parent) {
  if (!parent) return false
  return (ts.isFunctionDeclaration(parent) || ts.isFunctionExpression(parent) || ts.isClassDeclaration(parent) || ts.isClassExpression(parent) ||
    ts.isInterfaceDeclaration(parent) || ts.isTypeAliasDeclaration(parent) || ts.isEnumDeclaration(parent) || ts.isVariableDeclaration(parent) ||
    ts.isParameter(parent) || ts.isModuleDeclaration(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent) ||
    ts.isPropertySignature(parent) || ts.isBindingElement(parent) || ts.isNamespaceImport(parent)) && parent.name === node
}
function visit(node) {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node)) {
    const parent = node.parent
    const isSpecifier = parent && (ts.isExportSpecifier(parent) || ts.isImportSpecifier(parent) || ts.isImportClause(parent))
    if (isSpecifier) {
      const symbol = checker.getSymbolAtLocation(node)
      if (symbol) {
        bump(symbol)
        const target = targetOf(symbol)
        if (target !== symbol) bump(target)
      }
    }
    else if (ts.isIdentifier(node)) {
      const isPropertyName = parent && ((ts.isPropertyAccessExpression(parent) && parent.name === node) || (ts.isPropertyAssignment(parent) && parent.name === node) || (ts.isMethodDeclaration(parent) && parent.name === node))
      if (!isDeclarationName(node, parent) && !isPropertyName) {
        const symbol = checker.getSymbolAtLocation(node)
        if (symbol) {
          bump(symbol)
          const target = targetOf(symbol)
          if (target !== symbol) bump(target)
        }
      }
    }
  }
  ts.forEachChild(node, visit)
}
for (const sourceFile of program.getSourceFiles()) {
  if (sourceFile.isDeclarationFile) continue
  if (sourceFile.fileName.includes('/node_modules/')) continue
  visit(sourceFile)
}

const dead = exportsList.filter((item) => {
  if ((refs.get(item.symbol) || 0) !== 0) return false
  if (LOADER_FILES.has(item.file) && DYNAMIC_EXPORTS.has(item.name)) return false
  return true
})

console.log(`扫描文件 ${files.length} 个，导出 ${exportsList.length} 个，零引用 ${dead.length} 个`)
for (const item of dead) console.log(`  ${item.file} :: ${item.name}`)
if (dead.length > 0) {
  console.error('存在零引用导出：删除，或在 tools/check-dead-exports.mjs 中说明为何被动态加载。')
  process.exit(1)
}
console.log('零引用导出检查通过')
