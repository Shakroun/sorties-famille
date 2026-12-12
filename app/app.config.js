// L'adresse du site (racine ou sous-dossier) vient de EXPO_PUBLIC_BASE_URL, fixée au déploiement :
// "" pour https://sortiesenfamille.github.io/, "/sorties-famille" pour https://<compte>.github.io/sorties-famille/.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.EXPO_PUBLIC_BASE_URL ?? '' },
});
