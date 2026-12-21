// Types for the parts of Khronos's glTF validator (npm gltf-validator) that the tests use.
declare module 'gltf-validator' {
  export interface ValidationMessage { code: string; message: string; severity: number; pointer?: string }
  export interface ValidationReport { issues: { numErrors: number; numWarnings: number; numInfos: number; messages: ValidationMessage[] } }
  export function validateBytes(data: Uint8Array, options?: { uri?: string; ignoredIssues?: string[]; externalResourceFunction?: (uri: string) => Promise<Uint8Array> }): Promise<ValidationReport>;
  const validator: { validateBytes: typeof validateBytes };
  export default validator;
}
