RetroBoard est une rétrospective en temps réel, sans compte: un lien, et l'équipe est dans le board. Ce guide suit le déroulé d'une rétro, de la création du board à son export.

Les captures viennent de l'application elle-même, sur un board de démonstration avec des noms et des idées inventés. Le bouton en haut de chaque page change la langue et le thème clair ou sombre.

**Tout reste privé.** Le board est chiffré de bout en bout: la clé est dans le lien après le `#` et n'arrive jamais sur nos serveurs. Rien n'est stocké côté serveur, le board vit dans les navigateurs des participants.

**Chiffrement post-quantique.** Les nouveaux boards utilisent des clés de 256 bits, et quand le lien d'un board est remis à quelqu'un (rejoindre par code, passer à un nouveau lien) ou qu'un vote est scellé, un échange de clés hybride le protège : X25519 avec ML-KEM-1024, pour qu'un enregistrement fait aujourd'hui ne puisse pas être ouvert par un futur ordinateur quantique. Sur un board créé depuis cette version, l'auteur de chaque note est signé avec un algorithme classique et un algorithme post-quantique ensemble ; les salles de poker restent classiques pour l'instant. Le bouclier d'un board créé depuis cette version indique « Chiffrement post-quantique » ; les boards créés avant continuent de fonctionner avec leurs clés d'avant. La page de sécurité liste précisément ce qui est couvert.
