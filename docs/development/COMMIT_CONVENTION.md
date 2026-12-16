# Convention de commits

Écrivez des messages courts qui expliquent l'intention du changement. Une forme recommandée, facultative à adopter, est :

`type(portée): résumé à l'impératif`

Exemples adaptés à MonSecteur :

- `feat(secteur): gérer les indices de répétition bis et ter`
- `fix(api): paginer les tronçons de carte scolaire par lots de 100`
- `docs: préciser la procédure de publication`
- `refactor(ui): extraire la combobox d'établissements en module`
- `test(secteur): couvrir les voies multi-collèges`
- `chore(release): préparer la version 0.2.0`

Types utilisés : `feat`, `fix`, `docs`, `refactor`, `test`, `chore`. Portées usuelles : `api`, `secteur`, `ui`, `carte`, `pages`, `logo`, `release`.

Utilisez `!` ou un pied de message `BREAKING CHANGE:` pour signaler une incompatibilité, si cette convention est adoptée par le projet. Le type de commit peut aider à préparer le changelog mais ne détermine pas à lui seul le numéro SemVer : les responsables évaluent l'impact réel. Évitez les messages vagues comme `fix`, `update` ou `changes`.
