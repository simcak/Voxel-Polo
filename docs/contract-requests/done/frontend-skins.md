# Contract request: skiny v inventáři a jejich sundání

**Od:** feature/frontend · **Týká se:** `ItemRef` (§6.2), `POST /inventory/equip` (§6.3)

## Problém
1. Klient potřebuje vědět, který skin z inventáře je nasazený (`Player.skinId`), ale `ItemRef` skin neoznačuje.
2. Kontrakt neříká, jak se vrátit k výchozímu vzhledu (`DEFAULT` nemá položku).

## Návrh
- `ItemRef.skinId?: SkinId` u položek druhu `SKIN`.
- `POST /inventory/equip { itemId: null }` nasadí `DEFAULT`. Odpověď `Player` jako dnes.
- Při omezení `NO_SKINS` server dál přijme výběr, ale ostatním posílá `skinId: 'DEFAULT'` (`world:roster`).

## Frontend dnes
`src/ui/inventory.js` porovnává `item.skinId` s `Player.skinId` a „Sundat“ posílá `itemId: null`; mock obojí
umí (`src/net/mock/routes/profile.js`). Barvy skinů jsou v `CONFIG.scooter.skins`.
