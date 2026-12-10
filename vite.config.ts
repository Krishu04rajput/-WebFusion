import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// The pinned starter detaches both initialization promises from its caller.
function v86ErrorEvents(): Plugin {
  return {
    name: 'webcore-v86-error-events',
    transform(source, id) {
      if (!id.endsWith('/v86/build/libv86.mjs')) return
      const replacements = [
        ['this.continue_init(g,a)});this.zstd_worker', 'return this.continue_init(g,a)}).catch(error=>this.emulator_bus.send("webcore-init-error",error));this.zstd_worker'],
        ['setTimeout(d.bind(this),0)', 'setTimeout(()=>d.call(this).catch(error=>this.emulator_bus.send("webcore-init-error",error)),0)'],
        ['var a=this.cpu.main_loop();this.next_tick(a)', 'try{var a=this.cpu.main_loop();this.next_tick(a)}catch(error){this.stopping=this.running=!1;this.bus.send("emulator-stopped");this.bus.send("webcore-runtime-error",error)}'],
      ]
      let code = source
      for (const [before, after] of replacements) {
        if (code.split(before).length !== 2) this.error('The pinned v86 error hook changed. Review the runtime integration.')
        code = code.replace(before, after)
      }
      return { code, map: null }
    },
  }
}

const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }
export default defineConfig({
  plugins: [react(), v86ErrorEvents()],
  optimizeDeps: { exclude: ['v86'] },
  server: { headers },
  preview: { headers },
})
