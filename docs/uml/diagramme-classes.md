# Diagramme de classes UML — GeoAssist

Diagramme de classes des quatre collections Mongoose et de leurs relations. Les positions
sont des points GeoJSON (sous-schéma partagé `geojsonPoint`).

```mermaid
classDiagram
    class User {
        +String name
        +String email
        -String passwordHash
        +String role
        +Boolean isAvailable
        +Point location
        +Date locationUpdatedAt
        +comparePassword(plain) Boolean
        +preSaveHashHook()
    }

    class Secteur {
        +String code
        +String label
        +Boolean isActive
    }

    class Site {
        +String name
        +String address
        +ObjectId client
        +ObjectId secteur
        +Point location
    }

    class Intervention {
        +String title
        +String description
        +ObjectId client
        +ObjectId site
        +ObjectId secteur
        +ObjectId technician
        +Point location
        +String status
        +Date createdAt
        +Date closedAt
        +List~HistoryEntry~ history
        +List~Note~ notes
    }

    class Point {
        +String type
        +List~Number~ coordinates
    }

    class HistoryEntry {
        +String status
        +ObjectId actor
        +Date date
    }

    class Note {
        +String text
        +ObjectId author
        +Date date
    }

    User "1" --> "0..n" Site : possede (role client)
    User "1" --> "0..n" Intervention : demande (role client)
    User "0..1" --> "0..n" Intervention : traite (role technicien)
    Secteur "1" --> "0..n" Site : regroupe
    Secteur "1" --> "0..n" Intervention : reference (copie a la creation)
    Site "1" --> "0..n" Intervention : recoit le signalement
    Site "1" *-- "1" Point : localisation
    User "0..1" *-- "1" Point : derniere position
    Intervention "1" *-- "1" Point : copie du point du site
    Intervention "1" *-- "0..n" HistoryEntry : journal des statuts
    Intervention "1" *-- "0..n" Note : observations
```

## Notes de conception

- **References (`ref` ObjectId)** : les liens User→Site, User→Intervention, Secteur→Site,
  Site→Intervention sont des references MongoDB classiques, peuplables avec `.populate()`.
- **Copie (denormalisation)** : `Intervention.location` et `Intervention.secteur` sont des
  copies faites a la creation du signalement. L'agregation `$geoNear` s'execute ainsi
  directement sur la collection `interventions` sans `$lookup` prealable, et une
  intervention garde la verite du moment du signalement meme si le site bouge ensuite.
- **Sous-documents embarques** (`*--`) : `history` et `notes` vivent dans le document
  Intervention (append-only). Le point GeoJSON est un sous-schema partage par
  User, Site et Intervention, avec validation des bornes [longitude, latitude].
- **Status de Intervention** : enum `a_prendre_en_charge` → `affectee` → `en_cours` →
  `terminee` ; toute transition hors de ce cycle renvoie 409.
