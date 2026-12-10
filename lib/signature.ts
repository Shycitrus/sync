const SIGNATURE = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;

export function isSignature(value: string): boolean {
  return SIGNATURE.test(value) && value.length <= 100_000;
}
