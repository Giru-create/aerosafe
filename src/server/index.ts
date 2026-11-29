import app from './app'

const port = Number(process.env.PORT ?? 8787)
app.listen(port, () => {
  console.info(`AeroSafe server listening on port ${port}`)
})
