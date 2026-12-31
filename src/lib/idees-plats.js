// Plats simples proposés dans Repas (31/12/2026) : sans légumes, sauf haricots, petits pois et carottes.
// Quantités pour 2. Rayons : ceux de la liste de courses.
const i = (article, quantite, rayon) => ({ article, quantite, rayon })
export const IDEES_PLATS = [
  { nom: 'Pâtes bolognaise', ingredients: [i('Pâtes', '500 g', 'Épicerie'), i('Viande hachée', '400 g', 'Viande'), i('Sauce tomate', '1 pot', 'Épicerie'), i('Parmesan râpé', '1 sachet', 'Frais')] },
  { nom: 'Poulet, riz, petits pois', ingredients: [i('Blancs de poulet', '2', 'Viande'), i('Riz', '250 g', 'Épicerie'), i('Petits pois', '1 boîte', 'Épicerie')] },
  { nom: 'Couscous poulet merguez', ingredients: [i('Semoule', '250 g', 'Épicerie'), i('Cuisses de poulet', '2', 'Viande'), i('Merguez', '4', 'Viande'), i('Pois chiches', '1 boîte', 'Épicerie'), i('Carottes', '3', 'Légumes'), i('Bouillon cube', '1', 'Épicerie')] },
  { nom: 'Steak haché frites', ingredients: [i('Steaks hachés', '2', 'Viande'), i('Frites', '1 sachet', 'Surgelés')] },
  { nom: 'Hachis parmentier', ingredients: [i('Viande hachée', '400 g', 'Viande'), i('Purée en flocons', '1 sachet', 'Épicerie'), i('Lait', '50 cl', 'Frais'), i('Emmental râpé', '1 sachet', 'Frais')] },
  { nom: 'Pâtes carbonara', ingredients: [i('Pâtes', '500 g', 'Épicerie'), i('Lardons', '200 g', 'Frais'), i('Crème fraîche', '20 cl', 'Frais'), i('Œufs', '2', 'Frais'), i('Parmesan râpé', '1 sachet', 'Frais')] },
  { nom: 'Riz cantonais', ingredients: [i('Riz', '250 g', 'Épicerie'), i('Œufs', '3', 'Frais'), i('Dés de jambon', '150 g', 'Frais'), i('Petits pois', '1 boîte', 'Épicerie'), i('Sauce soja', '1 bouteille', 'Épicerie')] },
  { nom: 'Chili con carne', ingredients: [i('Viande hachée', '400 g', 'Viande'), i('Haricots rouges', '1 boîte', 'Épicerie'), i('Sauce tomate', '1 pot', 'Épicerie'), i('Riz', '250 g', 'Épicerie'), i('Épices chili', '1 sachet', 'Épicerie')] },
  { nom: 'Poulet curry coco, riz', ingredients: [i('Blancs de poulet', '2', 'Viande'), i('Lait de coco', '1 boîte', 'Épicerie'), i('Curry', '1 pot', 'Épicerie'), i('Riz', '250 g', 'Épicerie')] },
  { nom: 'Bœuf et haricots verts', ingredients: [i('Pavés de bœuf', '2', 'Viande'), i('Haricots verts', '1 sachet', 'Surgelés'), i('Pommes de terre', '600 g', 'Légumes')] },
  { nom: 'Gratin de pâtes au jambon', ingredients: [i('Pâtes', '400 g', 'Épicerie'), i('Dés de jambon', '200 g', 'Frais'), i('Crème fraîche', '20 cl', 'Frais'), i('Emmental râpé', '1 sachet', 'Frais')] },
  { nom: 'Wraps au poulet', ingredients: [i('Tortillas', '1 paquet', 'Épicerie'), i('Blancs de poulet', '2', 'Viande'), i('Emmental râpé', '1 sachet', 'Frais'), i('Sauce blanche', '1 flacon', 'Épicerie')] },
  { nom: 'Burgers maison', ingredients: [i('Pains à burger', '4', 'Épicerie'), i('Steaks hachés', '4', 'Viande'), i('Cheddar en tranches', '1 paquet', 'Frais'), i('Frites', '1 sachet', 'Surgelés')] },
  { nom: 'Saucisses purée', ingredients: [i('Saucisses', '4', 'Viande'), i('Purée en flocons', '1 sachet', 'Épicerie'), i('Lait', '50 cl', 'Frais')] },
  { nom: 'Croque-monsieur', ingredients: [i('Pain de mie', '1 paquet', 'Épicerie'), i('Jambon', '4 tranches', 'Frais'), i('Emmental en tranches', '1 paquet', 'Frais'), i('Beurre', '1', 'Frais')] },
  { nom: 'Boulettes sauce tomate, pâtes', ingredients: [i('Boulettes de bœuf', '1 barquette', 'Viande'), i('Pâtes', '500 g', 'Épicerie'), i('Sauce tomate', '1 pot', 'Épicerie')] },
  { nom: 'Poulet rôti, carottes, pommes de terre', ingredients: [i('Cuisses de poulet', '4', 'Viande'), i('Carottes', '4', 'Légumes'), i('Pommes de terre', '600 g', 'Légumes')] },
  { nom: 'Escalopes de poulet panées, riz', ingredients: [i('Escalopes de poulet panées', '2', 'Viande'), i('Riz', '250 g', 'Épicerie')] },
]
