# Power Automate Flow: Process Sale Entry from Adaptive Card

## Flow Overview

| Property | Value |
|----------|-------|
| **Name** | Process Sale Entry |
| **Trigger** | When someone responds to an adaptive card |
| **Connections** | Teams, Dataverse |
| **Premium** | No (Dataverse for Teams is included) |

---

## Flow Definition

```yaml
name: Process Sale Entry
trigger:
  type: "When someone responds to an adaptive card"
  
actions:

  # ===== 1. INITIALIZE VARIABLES =====
  
  - name: "Initialize basePoints"
    type: "InitializeVariable"
    inputs:
      name: "basePoints"
      type: "Integer"
      value: 0
      
  - name: "Initialize bonusPoints"
    type: "InitializeVariable"
    inputs:
      name: "bonusPoints"
      type: "Integer"
      value: 0
      
  - name: "Initialize calculationDetails"
    type: "InitializeVariable"
    inputs:
      name: "calculationDetails"
      type: "String"
      value: ""

  # ===== 2. GET PRODUCT RULES =====
  
  - name: "Get Product from Catalog"
    type: "Dataverse - List rows"
    inputs:
      tableName: "ProductCatalog"
      filter: "product_code eq '@{triggerBody()?['data']?['productName']}'"
      
  - name: "Set Product"
    type: "Compose"
    inputs: "@first(outputs('Get_Product_from_Catalog')?['body/value'])"

  # ===== 3. CALCULATE BASE POINTS =====
  
  - name: "Calculate Base Points"
    type: "Switch"
    expression: "@outputs('Set_Product')?['is_amount_based']"
    cases:
      
      # --- Case: Fixed Points ---
      "false":
        actions:
          - name: "Set Fixed Base Points"
            type: "SetVariable"
            inputs:
              name: "basePoints"
              value: "@outputs('Set_Product')?['base_points']"
              
          - name: "Append to Details - Fixed"
            type: "AppendToStringVariable"
            inputs:
              name: "calculationDetails"
              value: "Base: @{outputs('Set_Product')?['base_points']} pts (fixed)"
      
      # --- Case: Amount-Based Points ---
      "true":
        actions:
          - name: "Check if Tiered"
            type: "Condition"
            expression: "@equals(outputs('Set_Product')?['is_tiered'], true)"
            
            # Tiered calculation (Home Savings Fund)
            ifTrue:
              - name: "Parse Tier Rules"
                type: "ParseJSON"
                inputs:
                  content: "@outputs('Set_Product')?['tier_rules_json']"
                  
              - name: "Find Matching Tier"
                type: "Filter array"
                inputs:
                  from: "@body('Parse_Tier_Rules')"
                  where: "@and(
                    greaterOrEquals(triggerBody()?['data']?['monthlyDeposit'], item()?['min']),
                    lessOrEquals(triggerBody()?['data']?['monthlyDeposit'], item()?['max'])
                  )"
                  
              - name: "Set Tiered Points"
                type: "SetVariable"
                inputs:
                  name: "basePoints"
                  value: "@first(body('Find_Matching_Tier'))?['points']"
                  
            # Amount-proportional calculation (Funds, Insurance)
            ifFalse:
              - name: "Calculate Proportional Points"
                type: "Compose"
                inputs: "@mul(
                  div(
                    float(triggerBody()?['data']?['saleAmount']),
                    float(outputs('Set_Product')?['amount_threshold'])
                  ),
                  float(outputs('Set_Product')?['points_per_amount'])
                )"
                
              - name: "Apply Max Cap"
                type: "Compose"
                inputs: "@if(
                  greater(outputs('Set_Product')?['max_points'], 0),
                  min(outputs('Calculate_Proportional_Points'), outputs('Set_Product')?['max_points']),
                  outputs('Calculate_Proportional_Points')
                )"
                
              - name: "Set Amount-Based Points"
                type: "SetVariable"
                inputs:
                  name: "basePoints"
                  value: "@int(outputs('Apply_Max_Cap'))"

  # ===== 4. CALCULATE BONUS POINTS =====
  
  - name: "Check CRM Used"
    type: "Condition"
    expression: "@equals(triggerBody()?['data']?['crmUsed'], 'true')"
    ifTrue:
      - name: "Add CRM Bonus"
        type: "IncrementVariable"
        inputs:
          name: "bonusPoints"
          value: "@outputs('Set_Product')?['crm_bonus_points']"
      - name: "Append CRM to Details"
        type: "AppendToStringVariable"
        inputs:
          name: "calculationDetails"
          value: " | +@{outputs('Set_Product')?['crm_bonus_points']} CRM"
          
  - name: "Check PTR Used"
    type: "Condition"
    expression: "@equals(triggerBody()?['data']?['ptrUsed'], 'true')"
    ifTrue:
      - name: "Add PTR Bonus"
        type: "IncrementVariable"
        inputs:
          name: "bonusPoints"
          value: "@outputs('Set_Product')?['ptr_bonus_points']"
      - name: "Append PTR to Details"
        type: "AppendToStringVariable"
        inputs:
          name: "calculationDetails"
          value: " | +@{outputs('Set_Product')?['ptr_bonus_points']} PTR"

  # ===== 5. APPLY REFERRAL SPLIT =====
  
  - name: "Check Is Referral"
    type: "Condition"
    expression: "@greater(int(triggerBody()?['data']?['referralSource']), 0)"
    ifTrue:
      - name: "Get Split Percentage"
        type: "Switch"
        expression: "@triggerBody()?['data']?['referralSource']"
        cases:
          "1":  # Branch Referral
            - name: "Apply Branch Split"
              type: "SetVariable"
              inputs:
                name: "basePoints"
                value: "@int(mul(variables('basePoints'), outputs('Set_Product')?['referral_branch_split']))"
          "2":  # CC Referral - typically 100% to branch
            - name: "Apply CC Split"
              type: "Compose"
              inputs: "No split for CC referral"

  # ===== 6. APPLY ONLINE EDUCATION BONUS =====
  
  - name: "Check Online Education"
    type: "Condition"
    expression: "@and(
      equals(triggerBody()?['data']?['onlineEducation'], 'true'),
      greater(float(outputs('Set_Product')?['online_education_multiplier']), 1)
    )"
    ifTrue:
      - name: "Apply Education Multiplier"
        type: "SetVariable"
        inputs:
          name: "basePoints"
          value: "@int(mul(variables('basePoints'), outputs('Set_Product')?['online_education_multiplier']))"
      - name: "Append Education to Details"
        type: "AppendToStringVariable"
        inputs:
          name: "calculationDetails"
          value: " | x1.2 Online Education"

  # ===== 7. CALCULATE TOTAL =====
  
  - name: "Calculate Total Points"
    type: "Compose"
    inputs: "@add(variables('basePoints'), variables('bonusPoints'))"

  # ===== 8. SAVE TO DATAVERSE =====
  
  - name: "Create Sale Entry"
    type: "Dataverse - Add a new row"
    inputs:
      tableName: "SaleEntry"
      row:
        sale_title: "@{outputs('Set_Product')?['product_name']} - @{triggerBody()?['data']?['saleDate']}"
        sale_date: "@{triggerBody()?['data']?['saleDate']}"
        product_category: "@{triggerBody()?['data']?['productCategory']}"
        product_name: "@{triggerBody()?['data']?['productName']}"
        sale_amount: "@{triggerBody()?['data']?['saleAmount']}"
        monthly_deposit: "@{triggerBody()?['data']?['monthlyDeposit']}"
        crm_used: "@{if(equals(triggerBody()?['data']?['crmUsed'], 'true'), true, false)}"
        ptr_used: "@{if(equals(triggerBody()?['data']?['ptrUsed'], 'true'), true, false)}"
        online_education: "@{if(equals(triggerBody()?['data']?['onlineEducation'], 'true'), true, false)}"
        is_referral: "@{if(greater(int(triggerBody()?['data']?['referralSource']), 0), true, false)}"
        referral_source: "@{triggerBody()?['data']?['referralSource']}"
        customer_id: "@{triggerBody()?['data']?['customerId']}"
        notes: "@{triggerBody()?['data']?['notes']}"
        calculated_base_points: "@{variables('basePoints')}"
        calculated_bonus_points: "@{variables('bonusPoints')}"
        calculated_total_points: "@{outputs('Calculate_Total_Points')}"
        point_calculation_details: "@{variables('calculationDetails')}"
        status: 2  # Submitted

  # ===== 9. SEND CONFIRMATION CARD =====
  
  - name: "Post Confirmation Card"
    type: "Teams - Post adaptive card in a chat or channel"
    inputs:
      poster: "Flow bot"
      location: "Chat with Flow bot"
      recipient: "@{triggerBody()?['responder']?['userPrincipalName']}"
      adaptiveCard:
        # Reference: sale-confirmation-card.json
        # With data bindings:
        productName: "@{outputs('Set_Product')?['product_name']}"
        saleDate: "@{triggerBody()?['data']?['saleDate']}"
        saleAmount: "@{triggerBody()?['data']?['saleAmount']}"
        basePoints: "@{variables('basePoints')}"
        bonusPoints: "@{variables('bonusPoints')}"
        totalPoints: "@{outputs('Calculate_Total_Points')}"
        calculationDetails: "@{variables('calculationDetails')}"
        sellerName: "@{triggerBody()?['responder']?['displayName']}"
```

---

## Key Expressions Reference

### Amount-Based Calculation
```
// Points for Funds: 8 pts per 1.25M HUF
int(mul(
  div(float(saleAmount), 1250000),
  8
))

// Example: 2,500,000 HUF sale
// = (2500000 / 1250000) * 8 = 2 * 8 = 16 points
```

### Tiered Calculation (Home Savings)
```json
// tier_rules_json example:
[
  {"min": 0, "max": 19999, "points": 5},
  {"min": 20000, "max": 49999, "points": 10},
  {"min": 50000, "max": 99999, "points": 15},
  {"min": 100000, "max": 999999999, "points": 25}
]
```

### Max Points Cap (Insurance)
```
// 1 point per 216k, max 60 points
min(
  int(div(float(saleAmount), 216000)),
  60
)
```

---

## Error Handling

Add a "Scope" wrapper around calculation steps:

```yaml
- name: "Try Calculate"
  type: "Scope"
  actions:
    # ... all calculation steps ...
    
- name: "Catch Errors"
  type: "Scope"
  runAfter:
    "Try Calculate": ["Failed", "TimedOut"]
  actions:
    - name: "Send Error Notification"
      type: "Teams - Post message"
      inputs:
        message: "⚠️ Error processing sale. Please use the full app to record this sale."
```

---

## Daily Summary Flow (Separate)

```yaml
name: "Generate Daily Summary"
trigger:
  type: "Recurrence"
  schedule:
    frequency: "Day"
    time: "18:00"
    
actions:
  - name: "Get Today's Sales"
    type: "Dataverse - List rows"
    inputs:
      tableName: "SaleEntry"
      filter: "sale_date eq @{utcNow('yyyy-MM-dd')}"
      
  - name: "Group by Owner"
    type: "Select"
    # Group and sum by owner
    
  - name: "Create Summary Records"
    type: "Apply to each"
    # Create DailySummary entries
```
