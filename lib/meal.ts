type Meal = { name: string; modifierGroups: object[] }
export const isFries = (i: Meal) => /fries|french fry|ফ্রাইস|ফ্রেঞ্চ ফ্রাই/i.test(i.name)
export const isDrinkName = (i: Meal) => /borhani|lassi|coke|cola|pepsi|sprite|7.?up|water|juice|drink|lemon|coffee|\btea\b|বোরহানি|লাচ্ছি|পানি|জুস/i.test(i.name)
export const isMainName = (name: string) => /burger|chicken|বার্গার|চিকেন/i.test(name) && !/fries|ফ্রাই/i.test(name)
