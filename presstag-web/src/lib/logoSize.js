// Branding > Logo size (Small / Medium / Large). Each template keeps its own
// logo height; this setting scales it.
const SCALES = { small: 0.8, medium: 1, large: 1.25 };

export const logoScale = (size) => SCALES[size] || 1;
