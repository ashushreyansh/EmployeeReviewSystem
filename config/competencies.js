// The five levels of each competency describe what the reviewer has seen
const COMPETENCIES = [
  {
    key: "communication",
    name: "Communication",
    levels: [
      "Messages are often unclear or missing",
      "Needs follow-up questions to be understood",
      "Shares clear updates when needed",
      "Explains things well and listens carefully",
      "Makes difficult topics clear to any audience",
    ],
  },
  {
    key: "teamwork",
    name: "Teamwork",
    levels: [
      "Often works against the team",
      "Helps only when pushed",
      "Cooperates and does a fair share",
      "Offers help without being asked",
      "Makes the whole team work better",
    ],
  },
  {
    key: "ownership",
    name: "Ownership",
    levels: [
      "Leaves assigned work unfinished",
      "Needs regular reminders",
      "Finishes assigned work without reminders",
      "Spots problems early and fixes them",
      "Takes responsibility for outcomes beyond own tasks",
    ],
  },
  {
    key: "quality",
    name: "Work quality",
    levels: [
      "Work usually needs to be redone",
      "Work often needs corrections",
      "Work meets the expected standard",
      "Work is thorough with very few mistakes",
      "Work sets the standard for others",
    ],
  },
  {
    key: "delivery",
    name: "Delivery",
    levels: [
      "Misses most deadlines",
      "Misses some deadlines without warning",
      "Delivers on time or warns early",
      "Delivers on time, even under pressure",
      "Delivers early and helps others meet deadlines",
    ],
  },
];

module.exports = { COMPETENCIES };