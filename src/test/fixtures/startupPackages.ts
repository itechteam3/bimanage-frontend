// A copy of the backend's GET /onboarding/startup-packages answer (packageCatalogue.packageList()),
// for tests only. The app never reads this file: it always uses the API.
import type { StartupPackage } from "@/lib/workspace/api";

export const STARTUP_PACKAGES_FIXTURE = [
  {
    "id": "starter",
    "name": "Starter",
    "amount": 199999,
    "currency": "NGN",
    "tagline": "For businesses finding their feet",
    "summary": "Core business features",
    "days": 30,
    "features": {
      "dashboard": true,
      "store": "view_only",
      "settings": true,
      "inventory": true,
      "orders": true,
      "customers": true,
      "analytics": true,
      "tasks": true,
      "projects": true,
      "invoices": false,
      "messages": false,
      "bisupplynet": false,
      "bisupplynetSell": false,
      "notifications": true,
      "profile": true,
      "businessProfile": true,
      "upload": true,
      "customDomain": false
    },
    "includes": [
      {
        "area": "Start",
        "items": [
          {
            "key": "dashboard",
            "label": "Business dashboard",
            "value": true
          },
          {
            "key": "businessProfile",
            "label": "Business profile and settings",
            "value": true
          }
        ]
      },
      {
        "area": "Source",
        "items": [
          {
            "key": "bisupplynet",
            "label": "Buy from wholesalers on BiSupplyNet",
            "value": false
          },
          {
            "key": "bisupplynetSell",
            "label": "Sell to retailers on BiSupplyNet",
            "value": false
          }
        ]
      },
      {
        "area": "Sell",
        "items": [
          {
            "key": "store",
            "label": "Publish your online store",
            "value": "Build and preview only"
          },
          {
            "key": "storeTemplates",
            "label": "Store templates",
            "value": "Basic only"
          },
          {
            "key": "orders",
            "label": "Orders and sales",
            "value": true
          },
          {
            "key": "customers",
            "label": "Customer records",
            "value": true
          },
          {
            "key": "customDomain",
            "label": "Connect your own store domain",
            "value": false
          }
        ]
      },
      {
        "area": "Manage",
        "items": [
          {
            "key": "inventory",
            "label": "Inventory",
            "value": true
          },
          {
            "key": "projects",
            "label": "Projects and tasks",
            "value": true
          },
          {
            "key": "invoices",
            "label": "Invoices",
            "value": false
          },
          {
            "key": "messages",
            "label": "Messages",
            "value": false
          }
        ]
      },
      {
        "area": "Understand",
        "items": [
          {
            "key": "analytics",
            "label": "Analytics and reports",
            "value": true
          }
        ]
      },
      {
        "area": "Grow",
        "items": [
          {
            "key": "unlimitedUse",
            "label": "No daily credit limit",
            "value": true
          },
          {
            "key": "feliMessages",
            "label": "Unlimited FELI messages",
            "value": true
          },
          {
            "key": "feliActions",
            "label": "FELI actions (FELI drafts, you approve)",
            "value": false
          }
        ]
      }
    ],
    "afterExpiry": {
      "plan": "freemium",
      "planName": "Freemium",
      "dailyCredits": 100,
      "keepsPaidPlan": true,
      "stops": [
        {
          "key": "projects",
          "label": "Projects and tasks",
          "after": false
        },
        {
          "key": "unlimitedUse",
          "label": "No daily credit limit",
          "after": "100 credits a day"
        },
        {
          "key": "feliMessages",
          "label": "Unlimited FELI messages",
          "after": "20 a day"
        }
      ],
      "summary": "After 30 days the package ends and your account moves to Freemium (100 credits a day), unless you also pay for a Standard or Premium plan, which carries on. Nothing renews or charges automatically."
    },
    "oneTime": []
  },
  {
    "id": "standard",
    "name": "Standard",
    "amount": 299999,
    "currency": "NGN",
    "tagline": "For teams ready to grow",
    "summary": "Full feature set",
    "days": 30,
    "features": {
      "dashboard": true,
      "store": true,
      "settings": true,
      "inventory": true,
      "orders": true,
      "customers": true,
      "analytics": true,
      "tasks": true,
      "projects": true,
      "invoices": true,
      "messages": true,
      "bisupplynet": true,
      "bisupplynetSell": false,
      "notifications": true,
      "profile": true,
      "businessProfile": true,
      "upload": true,
      "customDomain": false
    },
    "includes": [
      {
        "area": "Start",
        "items": [
          {
            "key": "dashboard",
            "label": "Business dashboard",
            "value": true
          },
          {
            "key": "businessProfile",
            "label": "Business profile and settings",
            "value": true
          }
        ]
      },
      {
        "area": "Source",
        "items": [
          {
            "key": "bisupplynet",
            "label": "Buy from wholesalers on BiSupplyNet",
            "value": true
          },
          {
            "key": "bisupplynetSell",
            "label": "Sell to retailers on BiSupplyNet",
            "value": false
          }
        ]
      },
      {
        "area": "Sell",
        "items": [
          {
            "key": "store",
            "label": "Publish your online store",
            "value": true
          },
          {
            "key": "storeTemplates",
            "label": "Store templates",
            "value": "Basic and Standard only"
          },
          {
            "key": "orders",
            "label": "Orders and sales",
            "value": true
          },
          {
            "key": "customers",
            "label": "Customer records",
            "value": true
          },
          {
            "key": "customDomain",
            "label": "Connect your own store domain",
            "value": false
          }
        ]
      },
      {
        "area": "Manage",
        "items": [
          {
            "key": "inventory",
            "label": "Inventory",
            "value": true
          },
          {
            "key": "projects",
            "label": "Projects and tasks",
            "value": true
          },
          {
            "key": "invoices",
            "label": "Invoices",
            "value": true
          },
          {
            "key": "messages",
            "label": "Messages",
            "value": true
          }
        ]
      },
      {
        "area": "Understand",
        "items": [
          {
            "key": "analytics",
            "label": "Analytics and reports",
            "value": true
          }
        ]
      },
      {
        "area": "Grow",
        "items": [
          {
            "key": "unlimitedUse",
            "label": "No daily credit limit",
            "value": true
          },
          {
            "key": "feliMessages",
            "label": "Unlimited FELI messages",
            "value": true
          },
          {
            "key": "feliActions",
            "label": "FELI actions (FELI drafts, you approve)",
            "value": "Create a support ticket and create a project task"
          }
        ]
      }
    ],
    "afterExpiry": {
      "plan": "freemium",
      "planName": "Freemium",
      "dailyCredits": 100,
      "keepsPaidPlan": true,
      "stops": [
        {
          "key": "bisupplynet",
          "label": "Buy from wholesalers on BiSupplyNet",
          "after": false
        },
        {
          "key": "store",
          "label": "Publish your online store",
          "after": "Build and preview only"
        },
        {
          "key": "storeTemplates",
          "label": "Store templates",
          "after": "Basic only"
        },
        {
          "key": "projects",
          "label": "Projects and tasks",
          "after": false
        },
        {
          "key": "invoices",
          "label": "Invoices",
          "after": false
        },
        {
          "key": "messages",
          "label": "Messages",
          "after": false
        },
        {
          "key": "unlimitedUse",
          "label": "No daily credit limit",
          "after": "100 credits a day"
        },
        {
          "key": "feliMessages",
          "label": "Unlimited FELI messages",
          "after": "20 a day"
        },
        {
          "key": "feliActions",
          "label": "FELI actions (FELI drafts, you approve)",
          "after": false
        }
      ],
      "summary": "After 30 days the package ends and your account moves to Freemium (100 credits a day), unless you also pay for a Standard or Premium plan, which carries on. Nothing renews or charges automatically."
    },
    "oneTime": []
  },
  {
    "id": "premium",
    "name": "Premium",
    "amount": 499999,
    "currency": "NGN",
    "tagline": "For advanced business operations",
    "summary": "Everything plus premium store and full FELI actions",
    "days": 30,
    "features": {
      "dashboard": true,
      "store": true,
      "settings": true,
      "inventory": true,
      "orders": true,
      "customers": true,
      "analytics": true,
      "tasks": true,
      "projects": true,
      "invoices": true,
      "messages": true,
      "bisupplynet": true,
      "bisupplynetSell": true,
      "notifications": true,
      "profile": true,
      "businessProfile": true,
      "upload": true,
      "socialMedia": true,
      "automation": true,
      "customDomain": true
    },
    "includes": [
      {
        "area": "Start",
        "items": [
          {
            "key": "dashboard",
            "label": "Business dashboard",
            "value": true
          },
          {
            "key": "businessProfile",
            "label": "Business profile and settings",
            "value": true
          }
        ]
      },
      {
        "area": "Source",
        "items": [
          {
            "key": "bisupplynet",
            "label": "Buy from wholesalers on BiSupplyNet",
            "value": true
          },
          {
            "key": "bisupplynetSell",
            "label": "Sell to retailers on BiSupplyNet",
            "value": true
          }
        ]
      },
      {
        "area": "Sell",
        "items": [
          {
            "key": "store",
            "label": "Publish your online store",
            "value": true
          },
          {
            "key": "storeTemplates",
            "label": "Store templates",
            "value": true
          },
          {
            "key": "orders",
            "label": "Orders and sales",
            "value": true
          },
          {
            "key": "customers",
            "label": "Customer records",
            "value": true
          },
          {
            "key": "customDomain",
            "label": "Connect your own store domain",
            "value": true
          }
        ]
      },
      {
        "area": "Manage",
        "items": [
          {
            "key": "inventory",
            "label": "Inventory",
            "value": true
          },
          {
            "key": "projects",
            "label": "Projects and tasks",
            "value": true
          },
          {
            "key": "invoices",
            "label": "Invoices",
            "value": true
          },
          {
            "key": "messages",
            "label": "Messages",
            "value": true
          }
        ]
      },
      {
        "area": "Understand",
        "items": [
          {
            "key": "analytics",
            "label": "Analytics and reports",
            "value": true
          }
        ]
      },
      {
        "area": "Grow",
        "items": [
          {
            "key": "unlimitedUse",
            "label": "No daily credit limit",
            "value": true
          },
          {
            "key": "feliMessages",
            "label": "Unlimited FELI messages",
            "value": true
          },
          {
            "key": "feliActions",
            "label": "FELI actions (FELI drafts, you approve)",
            "value": true
          }
        ]
      }
    ],
    "afterExpiry": {
      "plan": "freemium",
      "planName": "Freemium",
      "dailyCredits": 100,
      "keepsPaidPlan": true,
      "stops": [
        {
          "key": "bisupplynet",
          "label": "Buy from wholesalers on BiSupplyNet",
          "after": false
        },
        {
          "key": "bisupplynetSell",
          "label": "Sell to retailers on BiSupplyNet",
          "after": false
        },
        {
          "key": "store",
          "label": "Publish your online store",
          "after": "Build and preview only"
        },
        {
          "key": "storeTemplates",
          "label": "Store templates",
          "after": "Basic only"
        },
        {
          "key": "customDomain",
          "label": "Connect your own store domain",
          "after": false
        },
        {
          "key": "projects",
          "label": "Projects and tasks",
          "after": false
        },
        {
          "key": "invoices",
          "label": "Invoices",
          "after": false
        },
        {
          "key": "messages",
          "label": "Messages",
          "after": false
        },
        {
          "key": "unlimitedUse",
          "label": "No daily credit limit",
          "after": "100 credits a day"
        },
        {
          "key": "feliMessages",
          "label": "Unlimited FELI messages",
          "after": "20 a day"
        },
        {
          "key": "feliActions",
          "label": "FELI actions (FELI drafts, you approve)",
          "after": false
        }
      ],
      "summary": "After 30 days the package ends and your account moves to Freemium (100 credits a day), unless you also pay for a Standard or Premium plan, which carries on. Nothing renews or charges automatically."
    },
    "oneTime": []
  }
] as StartupPackage[];
