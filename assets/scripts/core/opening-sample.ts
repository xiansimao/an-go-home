// The first three boards are available before the extra-level bundle loads.
export const OPENING_LEVELS = [
  {
    "id": "window-01",
    "version": 13,
    "rows": [
      "a> . . a",
      ". . . ."
    ],
    "difficulty": {
      "isTutorial": true,
      "highlight": "p0",
      "guide": "点小兔，送它回家",
      "hint": "点小兔，送它回家",
      "par": 1,
      "limit": 5,
      "campaign": {
        "block": 1,
        "score": 8
      },
      "chapter": {
        "phase": "lesson",
        "lesson": "slide",
        "buffer": false,
        "theme": "第一盏灯",
        "score": 4,
        "depth": 0
      },
      "reference": [
        "p0"
      ]
    },
    "floors": [],
    "partnerships": [],
    "obstacleDesign": []
  },
  {
    "id": "window-02",
    "version": 15,
    "rows": [
      "a> . .",
      ". . .",
      ". . a"
    ],
    "roads": [
      "0,0 2,0 2,2"
    ],
    "floors": [],
    "difficulty": {
      "isTutorial": true,
      "guide": "滑到弯角会停下，再点小兔继续。",
      "hint": "滑到弯角会停下，再点小兔继续。",
      "par": 2,
      "limit": 8,
      "reference": [
        "p0",
        "p0"
      ],
      "campaign": {
        "block": 2,
        "score": 16,
        "theme": "第一道弯"
      }
    }
  },
  {
    "id": "window-03",
    "version": 15,
    "rows": [
      "c> . .",
      "c . ."
    ],
    "roads": [
      "0,0 2,0 2,1 0,1"
    ],
    "floors": [],
    "difficulty": {
      "isTutorial": true,
      "guide": "每到一个弯角，看看箭头，再点小猫。",
      "hint": "每到一个弯角，看看箭头，再点小猫。",
      "par": 3,
      "limit": 9,
      "reference": [
        "p0",
        "p0",
        "p0"
      ],
      "campaign": {
        "block": 2,
        "score": 24,
        "theme": "折返小路"
      }
    }
  }
] as const;
