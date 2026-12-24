// `npm run dev`: the server for working on Seedee. It keeps its things in tmp/home and lets pages on this
// computer in. The two settings are made here because cmd.exe, which npm uses on Windows, can't make them
// in the script itself.
Object.assign(process.env, { SEEDEE_HOME: 'tmp/home', NODE_ENV: 'development' });
process.argv.splice(2, 0, 'serve', '--hmr'); // what else was typed comes after
await import('../ace.js');
