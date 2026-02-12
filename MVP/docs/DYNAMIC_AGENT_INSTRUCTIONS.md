# Dynamic Agent Instructions per Branch

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│ BRANCH SETTINGS TABLE (Dataverse)                               │
│ Managers can edit their row                                     │
└───────────────────────────────────┬─────────────────────────────┘
                                    │
                        On Conversation Start
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────┐
│ GLOBAL VARIABLES                                                │
│ Set from table based on calling user                            │
└───────────────────────────────────┬─────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────┐
│ INSTRUCTIONS (with variable interpolation)                      │
│ "You are assistant for {Global.BranchName}..."                  │
│ "{Global.CustomInstructions}"                                   │
└─────────────────────────────────────────────────────────────────┘
```

---

## Step 1: Create Branch Settings Table

**Table Name**: `bs_branchsettings`

| Column | Type | Description |
|--------|------|-------------|
| bs_branchname | Text (100) | Branch identifier |
| bs_managerid | Text (100) | User's Entra Object ID |
| bs_manageremail | Email | User's email (alternative lookup) |
| bs_custominstructions | Multiline Text (4000) | Custom agent behavior instructions |
| bs_language | Choice | HU / EN |
| bs_greeting | Text (500) | Custom greeting message |
| bs_bonusmultiplier | Decimal | Branch-specific multiplier |
| bs_active | Boolean | Enable/disable |

**Sample Data**:

| Branch | CustomInstructions | Language | Multiplier |
|--------|-------------------|----------|------------|
| Budapest | "Be formal and thorough. Always confirm calculations twice." | HU | 1.0 |
| Debrecen | "Be friendly and fast. Focus on quick answers." | HU | 1.1 |
| Szeged | "New branch - provide extra guidance and training tips." | HU | 1.0 |

---

## Step 2: Create Power Automate Flow

**Flow Name**: "Get Branch Settings for User"

```yaml
Trigger: When called from Copilot Studio
  Input Parameters:
    - userId (string) - User's Entra ID

Actions:

  1. List rows (Dataverse)
     Table: Branch Settings (bs_branchsettings)
     Filter: bs_managerid eq '{userId}' OR bs_manageremail eq '{userEmail}'
     Select: bs_branchname, bs_custominstructions, bs_language, bs_greeting, bs_bonusmultiplier

  2. Condition: If rows found
     
     Yes:
       Set variables from first row
     
     No:
       Use default values

  3. Respond to Copilot Studio
     Output:
       - branchName: coalesce(first(body('List_rows')?['value'])?['bs_branchname'], 'Default Branch')
       - customInstructions: coalesce(first(body('List_rows')?['value'])?['bs_custominstructions'], '')
       - language: coalesce(first(body('List_rows')?['value'])?['bs_language'], 'EN')
       - greeting: coalesce(first(body('List_rows')?['value'])?['bs_greeting'], 'Hello!')
       - multiplier: coalesce(first(body('List_rows')?['value'])?['bs_bonusmultiplier'], 1.0)
```

---

## Step 3: Create Global Variables in Copilot Studio

Go to **Settings** → **Variables** → **+ Add Global Variable**

| Variable Name | Type | Default Value |
|---------------|------|---------------|
| BranchName | String | "Default Branch" |
| CustomInstructions | String | "" |
| Language | String | "English" |
| Greeting | String | "Hello!" |
| BonusMultiplier | Number | 1.0 |

---

## Step 4: Configure "On Conversation Start" Topic

1. Go to **Topics** → **System** → **Conversation Start**
2. Add nodes:

```
[Action] Call Power Automate: "Get Branch Settings for User"
  Input: 
    userId = System.User.Id
  Output: 
    branchName, customInstructions, language, greeting, multiplier

[Set Variable] Global.BranchName = branchName
[Set Variable] Global.CustomInstructions = customInstructions
[Set Variable] Global.Language = language
[Set Variable] Global.Greeting = greeting
[Set Variable] Global.BonusMultiplier = multiplier

[Message] (Optional - for testing)
  "Connected as {Global.BranchName} branch."
```

---

## Step 5: Use Variables in Agent Instructions

Go to **Overview** → **Instructions**:

```
You are a sales tracking assistant for {Global.BranchName}.

{Global.CustomInstructions}

Core responsibilities:
- Help sellers record sales in the Branch Sales system
- Calculate points based on product rules from the Product Catalog
- Answer questions about scoring rules and bonuses
- Apply branch bonus multiplier of {Global.BonusMultiplier} when calculating

Language preference: {Global.Language}

Always explain how points were calculated so users understand the rules.
Be accurate with calculations - sellers rely on these for their performance tracking.
```

---

## What Managers Can Customize (Without IT)

| Field | Effect |
|-------|--------|
| Custom Instructions | Changes agent behavior/tone |
| Language | Changes response language |
| Greeting | Personalized welcome message |
| Bonus Multiplier | Branch-specific calculation factor |

---

## Demo Scenario

```
Manager Budapest logs in:
→ Agent loads Budapest settings
→ Instructions include: "Be formal and thorough..."
→ Multiplier: 1.0
→ Agent behaves formally, calculates with no bonus

Manager Debrecen logs in:
→ Agent loads Debrecen settings  
→ Instructions include: "Be friendly and fast..."
→ Multiplier: 1.1
→ Agent behaves casually, adds 10% branch bonus

Same agent definition, different runtime behavior!
```

---

## Implementation Checklist

- [ ] Create Branch Settings table in Dataverse
- [ ] Add sample data for 2-3 branches
- [ ] Create Power Automate flow "Get Branch Settings for User"
- [ ] Create Global Variables in Copilot Studio
- [ ] Modify "Conversation Start" topic to call flow and set variables
- [ ] Update Instructions to use variables
- [ ] Test with different user accounts
