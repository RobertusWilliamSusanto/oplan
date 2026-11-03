import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'next/navigation') {
    return nextResolve('next/navigation.js', context);
  }

  if (specifier === 'next/headers') {
    return nextResolve('next/headers.js', context);
  }

  if (specifier.startsWith('@/')) {
    const rel = specifier.slice(2);
    const full = path.resolve('src', rel);
    const withExt = full.endsWith('.ts') || full.endsWith('.tsx') || full.endsWith('.js') || full.endsWith('.mjs')
      ? full
      : `${full}.ts`;
    return nextResolve(pathToFileURL(withExt).href, context);
  }

  if (
    (specifier.startsWith('./') || specifier.startsWith('../')) &&
    !specifier.endsWith('.ts') &&
    !specifier.endsWith('.tsx') &&
    !specifier.endsWith('.js') &&
    !specifier.endsWith('.mjs')
  ) {
    try {
      return await nextResolve(`${specifier}.ts`, context);
    } catch {
      // fallback to nextResolve
    }
  }
  return nextResolve(specifier, context);
}
