import { connect } from '../server/client.mjs'
import { openBrowser } from '../server/launch.mjs'
const { url } = await connect()
console.log('册页 FolioMD  ' + url)
openBrowser(url)
