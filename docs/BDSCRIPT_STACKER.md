# Keepclip(Stacker) — Bot Designer for Discord (BDScript)

**Important:** One Discord application can use either BDFD hosting OR a custom Interaction Endpoint URL — not both at once.

If you use Vercel endpoints:
- Keepclip → `https://keepclip.vercel.app/api/keepclip-bot1`
- Keepclip(Stacker) → `https://keepclip.vercel.app/api/keepclip-bot2`

If you use **Bot Designer for Discord**, paste the scripts below into BDFD command editors instead.

Guild only: `1579496280995012728`  
Channel only: `1581137171732103199`  
Required role: `1581136104529207367`  
Fan role (XSCC): `1581136587104985098`

---

## Command: !XyreneSopiaCasiaCalixterio  (also slash /xscc)

```
$nomention
$onlyIf[$guildID==1579496280995012728;]
$onlyIf[$channelID==1581137171732103199;Please use this command in the verification channel.]
$onlyIf[$hasRole[$authorID;1581136104529207367]==true;You needed to ask owner to give this role one to you]
$giveRole[$authorID;1581136587104985098]
$title[Role granted]
$description[You have been given the Xyrene Sopia Casia Calixterio role!]
$color[#EB459E]
```

---

## Command: !FanStacker  (also /fanstacker)

```
$nomention
$onlyIf[$guildID==1579496280995012728;]
$onlyIf[$channelID==1581137171732103199;Please use this command in the verification channel.]
$onlyIf[$hasRole[$authorID;1581136104529207367]==true;You needed to ask owner to give this role one to you]
$title[Fan Role Commands]
$description[Claim fan roles with these commands:

**!XyreneSopiaCasiaCalixterio** or **/xscc**
→ Xyrene Sopia Casia Calixterio fan role

More fan commands can be added here.]
$color[#57F287]
```

---

## Command: !Help  (also /help)

```
$nomention
$onlyIf[$guildID==1579496280995012728;]
$onlyIf[$channelID==1581137171732103199;Please use this command in the verification channel.]
$onlyIf[$hasRole[$authorID;1581136104529207367]==true;You needed to ask owner to give this role one to you]
$title[Bot Commands — Keepclip(Stacker)]
$description[**General**
!Help / /help — this list
!FanStacker / /fanstacker — fan role command list

**Fan roles**
!XyreneSopiaCasiaCalixterio / /xscc — claim fan role

All commands work only in the verification channel.]
$color[#5865F2]
```

---

## Bot permissions checklist
1. Enable **Manage Roles**
2. Place **Keepclip(Stacker)** role **above** fan roles it assigns
3. Invite with applications.commands + bot scopes
4. Restrict to guild `1579496280995012728`
