let compiledRuntime: WebAssembly.Module | undefined

async function compile(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Could not load the v86 runtime (HTTP ${response.status}).`)
  const streaming = typeof WebAssembly.compileStreaming === 'function'
    && response.headers.get('Content-Type')?.split(';')[0].trim() === 'application/wasm'
  return streaming ? WebAssembly.compileStreaming(response) : WebAssembly.compile(await response.arrayBuffer())
}

export async function loadRuntime(primary: string, fallback: string, signal: AbortSignal) {
  if (compiledRuntime) return compiledRuntime
  let runtime: WebAssembly.Module
  try {
    runtime = await compile(primary, signal)
  } catch {
    signal.throwIfAborted()
    runtime = await compile(fallback, signal)
  }
  signal.throwIfAborted()
  compiledRuntime = runtime
  return runtime
}
