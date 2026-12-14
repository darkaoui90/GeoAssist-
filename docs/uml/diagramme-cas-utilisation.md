# Diagramme de cas d'utilisation UML — GeoAssist

Les deux acteurs du systeme et leurs cas d'utilisation (user stories US01 à US13).

```mermaid
flowchart LR
    Client(("Client"))
    Technicien(("Technicien"))

    subgraph GeoAssist["Application GeoAssist"]
        UC1(["US01 : Se connecter / se deconnecter"])
        UC2(["US02 : Consulter les secteurs actifs et ses sites"])
        UC3(["US03 : Creer un site localise"])
        UC4(["US04 : Modifier nom et adresse du site"])
        UC5(["US05 : Signaler une panne"])
        UC6(["US06 : Filtrer et consulter ses signalements"])
        UC7(["US07 : Enregistrer sa position (navigateur ou carte)"])
        UC8(["US08 : Rechercher des demandes proches (rayon)"])
        UC9(["US09 : Prendre en charge une demande"])
        UC10(["US10 : Demarrer puis terminer une mission"])
        UC11(["US11 : Ajouter une note (1 a 1000 caracteres)"])
        UC12(["US12 : Consulter le journal des statuts"])
        UC13(["US13 : Consulter ses indicateurs par secteur"])
    end

    Client --> UC1
    Technicien --> UC1
    Client --> UC2
    Client --> UC3
    Client --> UC4
    Client --> UC5
    Client --> UC6
    Client --> UC13
    Technicien --> UC7
    Technicien --> UC8
    Technicien --> UC9
    Technicien --> UC10
    Client --> UC11
    Technicien --> UC11
    Client --> UC12
    Technicien --> UC12

    UC5 -.->|include| UC3
    UC8 -.->|include| UC7
    UC9 -.->|include| UC8
    UC10 -.->|include| UC9
    UC11 -.->|extend, si intervention ouverte| UC12
```

## Regles du modele

- **US01** : un JWT identifie l'utilisateur ; le serveur deduit l'auteur et le
  proprietaire de la session, jamais du corps de la requete.
- **US03/US05** : le secteur doit etre actif ; le point GeoJSON [longitude, latitude]
  est valide cote serveur (bornes incluses).
- **US07** : le technicien demarre indisponible ; position et horodatage sont
  enregistres ensemble.
- **US08** : eligibility = disponible + position + aucune mission active ; recherche
  limitee a 5 resultats tries par distance croissante, rayon 0,1 a 50 km.
- **US09** : reverification serveur de l'eligibilite, du rayon et du statut ; une seule
  prise en charge concurrente aboutit (409 sinon).
- **US10** : seul le technicien affecte peut changer le statut ; une cloture avant
  demarrage est refusee (409).
- **US11/US12** : acces reserve a l'auteur client et au technicien affecte ; le journal
  reste consultable apres cloture.
- Hors perimetre : inscription, changement de role, suppression de site, abandon,
  transfert, reouverture.
