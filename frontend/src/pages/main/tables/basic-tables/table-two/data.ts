import type { CrmOrder } from "./types";

export const recentOrdersData: CrmOrder[] = [
  {
    id: "1",
    dealId: "DE124321",
    user: {
      name: "John Doe",
      username: "1001",
      initials: "JD",
      avatarClassName:
        "bg-brand-50 text-brand-500 dark:bg-brand-500/15 dark:text-brand-400",
    },
    productName: "Software License",
    dealValue: "$18,50.34",
    closeDate: "2024-06-15",
    status: "complete",
  },
  {
    id: "2",
    dealId: "DE124322",
    user: {
      name: "Kierra Franci",
      username: "1002",
      initials: "KF",
      avatarClassName:
        "bg-pink-50 text-pink-600 dark:bg-pink-500/15 dark:text-pink-400",
    },
    productName: "Software License",
    dealValue: "$18,50.34",
    closeDate: "2024-06-15",
    status: "complete",
  },
  {
    id: "3",
    dealId: "DE124323",
    user: {
      name: "Emerson Workman",
      username: "1003",
      initials: "EW",
      avatarClassName:
        "bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400",
    },
    productName: "Software License",
    dealValue: "$18,50.34",
    closeDate: "2024-06-15",
    status: "pending",
  },
  {
    id: "4",
    dealId: "DE124324",
    user: {
      name: "Chance Philips",
      username: "1004",
      initials: "CP",
      avatarClassName:
        "bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400",
    },
    productName: "Software License",
    dealValue: "$18,50.34",
    closeDate: "2024-06-15",
    status: "complete",
  },
  {
    id: "5",
    dealId: "DE124325",
    user: {
      name: "Terry Geidt",
      username: "1005",
      initials: "TG",
      avatarClassName:
        "bg-green-50 text-green-600 dark:bg-green-500/15 dark:text-green-400",
    },
    productName: "Software License",
    dealValue: "$18,50.34",
    closeDate: "2024-06-15",
    status: "complete",
  },
];
