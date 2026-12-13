export class ConversionError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
