/**
 * Puppeteer-based Mermaid renderer
 * Uses a real browser to render diagrams, avoiding DOMPurify issues
 */

import { RenderOptions, RenderResult } from '../types/index.js';
import { detectDiagramType } from './mermaid.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

let browser: any = null;
let hasChrome = true;

/**
 * Check if Chrome is available
 */
function checkChromeAvailable(): boolean {
  const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || 
                        '/usr/bin/chromium' || 
                        '/usr/bin/chromium-browser' ||
                        '/usr/bin/google-chrome' ||
                        '/usr/bin/chrome';
  
  try {
    require('fs').accessSync(executablePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Initialize Puppeteer browser
 */
async function initBrowser(): Promise<any> {
  if (hasChrome && !browser) {
    try {
      const puppeteer = (await import('puppeteer')).default;
      const executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || 
                            '/usr/bin/chromium' || 
                            '/usr/bin/chromium-browser' || 
                            undefined;
      
      console.log('🏷️  CODE VERSION: 1.0.0-umd-static-dockerhub-v2 🏷️');
      console.log('🔍 Puppeteer executable path:', executablePath);
      
      browser = await puppeteer.launch({
        headless: true,
        executablePath,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--disable-crash-reporter',
          '--no-crash-upload',
          '--disable-breakpad',
          '--disable-extensions'
        ]
      });
      console.log('✅ Browser launched successfully');
    } catch (error) {
      console.warn('⚠️  Failed to launch browser, using fallback mode:', error);
      hasChrome = false;
      browser = null;
    }
  }
  return browser;
}

/**
 * Generate a simple SVG placeholder (fallback when no Chrome available)
 */
function generatePlaceholderSVG(code: string, diagramType: string): string {
  const nodeCount = (code.match(/\w+(?:\[.*?\])?/g) || []).length;
  const edgeCount = (code.match(/--[->]?|==>[>]?|\.\.[->]?/g) || []).length;
  
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
  <rect width="100%" height="100%" fill="#f8f9fa"/>
  <text x="400" y="250" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" fill="#333">
    Mermaid Diagram - ${diagramType}
  </text>
  <text x="400" y="300" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#666">
    Nodes: ${nodeCount} | Edges: ${edgeCount}
  </text>
  <text x="400" y="350" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" fill="#999">
    (Chrome required for full rendering - placeholder mode)
  </text>
  <rect x="50" y="400" width="700" height="150" fill="#fff" stroke="#ddd" rx="5"/>
  <text x="400" y="420" text-anchor="middle" font-family="monospace" font-size="10" fill="#333">
    ${code.substring(0, 80)}${code.length > 80 ? '...' : ''}
  </text>
</svg>`;
}

/**
 * Render diagram using Puppeteer
 */
export async function renderDiagramWithPuppeteer(
  code: string,
  options: RenderOptions = {}
): Promise<RenderResult> {
  const startTime = Date.now();
  const diagramType = detectDiagramType(code) || 'unknown';
  
  console.log('🎨 Starting diagram render...');
  
  // Check if Chrome is available
  if (!checkChromeAvailable()) {
    console.warn('⚠️  Chrome not available, using placeholder mode');
    const svg = generatePlaceholderSVG(code, diagramType);
    
    const nodeCount = (code.match(/\w+(?:\[.*?\])?/g) || []).length;
    const edgeCount = (code.match(/--[->]?|==>[>]?|\.\.[->]?/g) || []).length;
    
    return {
      svg,
      width: 800,
      height: 600,
      errors: [],
      warnings: ['Chrome not available - using placeholder SVG'],
      metadata: {
        diagramType,
        nodeCount,
        edgeCount,
        renderTime: Date.now() - startTime
      }
    };
  }
  
  const browser = await initBrowser();
  if (!browser) {
    console.warn('⚠️  Browser not available, using placeholder mode');
    const svg = generatePlaceholderSVG(code, diagramType);
    
    const nodeCount = (code.match(/\w+(?:\[.*?\])?/g) || []).length;
    const edgeCount = (code.match(/--[->]?|==>[>]?|\.\.[->]?/g) || []).length;
    
    return {
      svg,
      width: 800,
      height: 600,
      errors: [],
      warnings: ['Browser not available - using placeholder SVG'],
      metadata: {
        diagramType,
        nodeCount,
        edgeCount,
        renderTime: Date.now() - startTime
      }
    };
  }
  
  const page = await browser.newPage();
  
  // Enable console logs from the browser page
  page.on('console', (msg: any) => console.log('🌐 Browser console:', msg.type(), msg.text()));
  page.on('pageerror', (error: any) => console.error('❌ Browser error:', error.message));
  page.on('requestfailed', (request: any) => console.error('❌ Request failed:', request.url(), request.failure()?.errorText));
  
  try {
    // Set viewport
    await page.setViewport({ width: 1920, height: 1080 });
    console.log('✅ Viewport set');
    
    // Load Mermaid UMD bundle from local node_modules (NO internet required!)
    console.log('📦 Loading Mermaid from local UMD bundle...');
    const mermaidPath = join(__dirname, '../../node_modules/mermaid/dist/mermaid.min.js');
    const mermaidCode = readFileSync(mermaidPath, 'utf-8');
    
    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <script>
    // Inline Mermaid UMD library (no CDN dependency, no module resolution issues)
    ${mermaidCode}
    
    // Initialize mermaid (it's now available as global)
    mermaid.initialize({
      startOnLoad: false,
      theme: '${options.config?.theme || 'default'}',
      securityLevel: 'loose',
      fontFamily: '${options.config?.fontFamily || 'Arial, sans-serif'}',
      logLevel: 'error'
    });
    
    window.renderReady = true;
  </script>
</head>
<body>
  <div id="diagram"></div>
</body>
</html>
    `;
    
    console.log('📄 Setting page content...');
    await page.setContent(html);
    console.log('✅ Page content set');
    
    // Wait for Mermaid to be ready
    console.log('⏳ Waiting for Mermaid to load...');
    await page.waitForFunction('window.renderReady === true', { timeout: 30000 });
    console.log('✅ Mermaid loaded and ready');
    
    // Render the diagram
    console.log('🎨 Rendering diagram with Mermaid...');
    const result = await page.evaluate(async (diagramCode: string) => {
      try {
        console.log('Evaluating in browser context...');
        const diagramId = 'mermaid-diagram';
        const { svg } = await (window as any).mermaid.render(diagramId, diagramCode);
        console.log('SVG rendered, length:', svg.length);
        
        // Extract dimensions
        const parser = new DOMParser();
        const doc = parser.parseFromString(svg, 'image/svg+xml');
        const svgEl = doc.querySelector('svg');
        
        const width = parseInt(svgEl?.getAttribute('width') || '800');
        const height = parseInt(svgEl?.getAttribute('height') || '600');
        console.log('Dimensions:', width, 'x', height);
        
        return { svg, width, height };
      } catch (error: any) {
        console.error('Rendering error in browser:', error);
        throw new Error(error.message || 'Rendering failed');
      }
    }, code);
    console.log('✅ Diagram rendered successfully');
    
    const renderTime = Date.now() - startTime;
    
    // Generate metadata
    const nodeCount = (code.match(/\w+(?:\[.*?\])?/g) || []).length;
    const edgeCount = (code.match(/--[->]?|==>[>]?|\.\.[->]?/g) || []).length;
    
    return {
      svg: result.svg,
      width: result.width,
      height: result.height,
      errors: [],
      warnings: [],
      metadata: {
        diagramType: diagramType || 'unknown',
        nodeCount,
        edgeCount,
        renderTime
      }
    };
    
  } catch (error: any) {
    console.error('Puppeteer rendering failed, using placeholder:', error.message);
    const svg = generatePlaceholderSVG(code, diagramType);
    
    const nodeCount = (code.match(/\w+(?:\[.*?\])?/g) || []).length;
    const edgeCount = (code.match(/--[->]?|==>[>]?|\.\.[->]?/g) || []).length;
    
    return {
      svg,
      width: 800,
      height: 600,
      errors: [],
      warnings: [`Rendering failed, using placeholder: ${error.message}`],
      metadata: {
        diagramType,
        nodeCount,
        edgeCount,
        renderTime: Date.now() - startTime
      }
    };
  } finally {
    await page.close();
  }
}

/**
 * Cleanup browser instance
 */
export async function closeBrowser(): Promise<void> {
  if (browser) {
    await browser.close();
    browser = null;
  }
}