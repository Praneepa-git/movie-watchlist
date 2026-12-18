// Setting the mode in JavaScript keeps the npm command portable across Windows and Unix shells.
process.env.NODE_ENV = 'production';
await import('./server.js');
