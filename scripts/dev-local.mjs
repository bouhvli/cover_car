// Runs the app on a private local database, so trying things out never touches Neon.
process.env.LOCAL_DB = '1'
const { createServer } = await import('vite')
const server = await createServer({ server: { port: Number(process.env.PORT) || 5180 } })
await server.listen()
server.printUrls()
