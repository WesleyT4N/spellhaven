// The shaders of the stage (diorama.ts), a file for each part of the picture: how the ground, the cards and models on it, their ink
// and shadows, and the finished picture are worked out for each pixel. They work in map pixels (x, y on the ground, h above it),
// as diorama.ts explains. stageMaterials.ts makes a material of each.
// Four rules keep them safe on phones, whose graphics drivers forgive less than a computer's: a picture is read with
// textureLod (its level given; none has smaller copies) wherever the reading may be skipped for some pixels, since a plain
// texture() there is undefined in GLSL ES; nothing is passed between functions in global variables; no VERT_ shader
// reads a picture (a phone's chip places the corners of one frame while it still colours the one before); and nothing
// reads a shadow map (the PowerVR driver of the Pixel 10 crashes on them): shadows are laid on the ground as shapes (VERT_CAST).
export { CARD, FEET, LAMPS, VERT_LIT, VERT_WORLD } from './shaders/common';
export * from './shaders/finish';
export * from './shaders/ground';
export * from './shaders/meadow';
export * from './shaders/shadows';
export * from './shaders/standing';
