import { parseDocument } from './parseDocument'
self.onmessage = ({ data: { id, revision, raw } }) => {
  try {
    self.postMessage({ id, revision, result: parseDocument(raw) })
  } catch (error) {
    self.postMessage({ id, revision, error: String(error) })
  }
}
