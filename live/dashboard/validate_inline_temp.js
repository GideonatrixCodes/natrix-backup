const fs = require('fs');
const html = fs.readFileSync('app.html', 'utf8');
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
scripts.forEach((match, index) => { try { new Function(match[1]); } catch (error) { console.error('Script', index, error.message); process.exitCode = 1; } });
console.log('Inline scripts checked:', scripts.length);
