export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('./') && !specifier.endsWith('.ts') && !specifier.endsWith('.js') && !specifier.endsWith('.mjs')) {
    try {
      return await nextResolve(`${specifier}.ts`, context);
    } catch {
      // fallback to nextResolve
    }
  }
  return nextResolve(specifier, context);
}
