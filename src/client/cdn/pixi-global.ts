/**
 * Aperçu publié (mode « preview ») : Pixi est chargé depuis jsDelivr (pixi.min.js + unsafe-eval.min.js, même version
 * que package.json), qui expose la variable globale PIXI. Ce module la réexporte sous les noms importés par le code.
 * En développement et dans les tests, c'est le paquet npm « pixi.js » qui est utilisé.
 */
type PixiModule = typeof import("pixi.js");
// Pas d'exception ici (elle laisserait la page blanche) : main.ts vérifie la présence de Pixi et affiche un message.
const P = (globalThis as unknown as { PIXI?: PixiModule }).PIXI ?? ({} as PixiModule);

export const Application = P.Application;
export const Container = P.Container;
export const Graphics = P.Graphics;
export const Sprite = P.Sprite;
export const Text = P.Text;
export const Texture = P.Texture;
export const BitmapFont = P.BitmapFont;
export const BitmapText = P.BitmapText;
export const TilingSprite = P.TilingSprite;
