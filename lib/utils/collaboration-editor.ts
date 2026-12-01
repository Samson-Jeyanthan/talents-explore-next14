/** Values may be populated lookup documents or mobile dropdown selections. */
export function collaborationSelection(value: any): string {
  if (value == null) return "";
  if (typeof value === "object")
    return String(value._id ?? value.id ?? value.value ?? "");
  return String(value);
}

const present = (value: any) => typeof value === "string" && !!value.trim();
// Date.parse normalizes invalid calendar days (for example 30 February).
// Check the entered calendar and clock fields before parsing the instant.
const date = (value: any) => {
  if (!present(value)) return false;
  const parts =
    /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.exec(
      value,
    );
  if (!parts) return false;
  const [, year, month, day, hour, minute, second] = parts;
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > days[m - 1]) return false;
  if (
    hour !== undefined &&
    (Number(hour) > 23 || Number(minute) > 59 || Number(second || 0) > 59)
  )
    return false;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return false;
  // Reject nonexistent local times during a daylight-saving clock change.
  if (hour !== undefined && !/(Z|[+-]\d{2}:\d{2})$/.test(value))
    return (
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d &&
      parsed.getHours() === Number(hour) &&
      parsed.getMinutes() === Number(minute)
    );
  return true;
};
const time = (value: any) =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

type DateContext = { now?: Date; original?: any };

export function collaborationDateBounds(now: Date | null = new Date()) {
  if (!now) return { minDate: undefined, minDateTime: undefined };
  const today = `${now.getFullYear().toString().padStart(4, "0")}-${(now.getMonth() + 1).toString().padStart(2, "0")}-${now.getDate().toString().padStart(2, "0")}`;
  return { minDate: today, minDateTime: `${today}T00:00` };
}

function pastDate(value: string, original: any, now: Date) {
  // Mobile's picker limits new selections, but retains saved historical dates.
  return (
    value !== original &&
    value.slice(0, 10) < collaborationDateBounds(now).minDate!
  );
}
const coordinates = (value: any) =>
  value.longitude !== "" &&
  value.latitude !== "" &&
  Number.isFinite(Number(value.longitude)) &&
  Math.abs(Number(value.longitude)) <= 180 &&
  Number.isFinite(Number(value.latitude)) &&
  Math.abs(Number(value.latitude)) <= 90;

export function collaborationRoleError(
  role: any,
  context: DateContext = {},
): string {
  const now = context.now || new Date();
  if (!present(role.name) || !present(role.description))
    return "Enter the role name and description.";
  if (
    !role.skills?.length ||
    role.skills.some(
      (skill: any) =>
        !present(skill.mainCategoryId) || !present(skill.subCategoryId),
    )
  )
    return "Select a main category and subcategory for every skill.";
  if (!present(role.paymentDetails?.payment))
    return "Select the role payment option.";
  const amount = role.paymentDetails?.amount;
  if (
    amount !== "" &&
    amount != null &&
    (!Number.isFinite(Number(amount)) || Number(amount) < 0)
  )
    return "Enter a valid payment amount.";
  if (
    !["DATE_SETS", "BY_DATE", "BY_DAYS"].includes(role.timeLineType) ||
    !role.timeLine?.length
  )
    return "Add at least one role timeline.";
  for (let index = 0; index < role.timeLine.length; index++) {
    const timeline = role.timeLine[index];
    const originals =
      role.timeLineType === context.original?.timeLineType
        ? context.original.timeLine || []
        : [];
    const original =
      originals.find((item: any) =>
        ["date", "startTime", "endTime", "startDate", "endDate"].every(
          (key) => item[key] === timeline[key],
        ),
      ) || originals[index];
    if (
      !["ONLINE", "MEETUP", "HYBRID"].includes(timeline.mode) ||
      !present(timeline.location) ||
      !coordinates(timeline)
    )
      return "Select a mode and location for every timeline.";
    if (
      role.timeLineType === "BY_DATE" &&
      (!date(timeline.startDate) ||
        !date(timeline.endDate) ||
        Date.parse(timeline.endDate) <= Date.parse(timeline.startDate))
    )
      return "Choose a timeline end date after its start date.";
    if (
      role.timeLineType === "BY_DAYS" &&
      !present(String(timeline.expectedDays ?? ""))
    )
      return "Enter the expected duration for every timeline.";
    if (
      role.timeLineType === "DATE_SETS" &&
      (!date(timeline.date) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(timeline.date) ||
        !time(timeline.startTime) ||
        !time(timeline.endTime) ||
        !date(`${timeline.date}T${timeline.startTime}`) ||
        !date(`${timeline.date}T${timeline.endTime}`) ||
        timeline.endTime <= timeline.startTime ||
        !present(timeline.title))
    )
      return "Add a schedule title, date, and end time after its start time.";
    if (
      role.timeLineType === "DATE_SETS" &&
      pastDate(timeline.date, original?.date, now)
    )
      return "Choose a schedule date today or later.";
    if (
      role.timeLineType === "BY_DATE" &&
      (pastDate(timeline.startDate, original?.startDate, now) ||
        pastDate(timeline.endDate, original?.endDate, now))
    )
      return "Choose role start and end dates today or later.";
  }
  return "";
}

/** Validate steps individually as well as before the final network request. */
export function collaborationStepError(
  form: any,
  step: number,
  context: DateContext = {},
): string {
  const now = context.now || new Date();
  const original = context.original;
  if (step === 0) {
    if (
      !present(form.title) ||
      !present(form.description) ||
      !present(form.location) ||
      !coordinates(form)
    )
      return "Enter a title, description, and project location.";
    if (!date(form.deadlineToApply))
      return "Choose a valid application deadline.";
    if (pastDate(form.deadlineToApply, original?.deadlineToApply, now))
      return "Choose an application deadline today or later.";
    if (
      !present(String(form.expectedDays ?? "")) &&
      (!date(form.expectedStartDate) || !date(form.expectedEndDate))
    )
      return "Add an expected duration or both start and end dates.";
    if (
      (form.expectedStartDate || form.expectedEndDate) &&
      (!date(form.expectedStartDate) ||
        !date(form.expectedEndDate) ||
        Date.parse(form.expectedEndDate) <= Date.parse(form.expectedStartDate))
    )
      return "Choose an expected end date after the start date, or clear both dates.";
    if (
      form.expectedStartDate &&
      (pastDate(form.expectedStartDate, original?.expectedStartDate, now) ||
        pastDate(form.expectedEndDate, original?.expectedEndDate, now))
    )
      return "Choose expected project dates today or later.";
    const datesChanged =
      !original ||
      ["deadlineToApply", "expectedStartDate", "expectedEndDate"].some(
        (key) => form[key] !== original[key],
      );
    if (
      datesChanged &&
      form.expectedEndDate &&
      Date.parse(form.expectedEndDate) > Date.parse(form.deadlineToApply)
    )
      return "Expected project dates must be on or before the application deadline.";
  }
  if (step === 1) {
    if (!form.roles?.length) return "Add at least one role.";
    for (let index = 0; index < form.roles.length; index++) {
      const role = form.roles[index];
      const error = collaborationRoleError(role, {
        now,
        original: original?.roles?.find(
          (item: any) => role.roleId && item.roleId === role.roleId,
        ),
      });
      if (error) return `Role ${index + 1}: ${error}`;
    }
  }
  if (step === 2) {
    if (
      !present(form.productionInfo?.title) ||
      !present(form.productionInfo?.type)
    )
      return "Enter the production or company name and production type.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactInfo?.email ?? ""))
      return "Enter a valid contact email address.";
    const audience = form.targetedAudience;
    if (
      !Number.isFinite(Number(audience.ageMin)) ||
      !Number.isFinite(Number(audience.ageMax)) ||
      Number(audience.ageMin) < 13 ||
      Number(audience.ageMax) > 100 ||
      Number(audience.ageMin) > Number(audience.ageMax)
    )
      return "Choose an audience age range between 13 and 100, with minimum before maximum.";
    if (
      !Number.isFinite(Number(audience.publicRating)) ||
      Number(audience.publicRating) < 0 ||
      Number(audience.publicRating) > 5
    )
      return "Choose a minimum public rating between 0 and 5.";
    if (audience.location && !coordinates(audience))
      return "Select a valid audience location.";
    if (
      form.links
        .split(",")
        .map((link: string) => link.trim())
        .filter(Boolean)
        .some((link: string) => {
          try {
            return !["http:", "https:"].includes(new URL(link).protocol);
          } catch {
            return true;
          }
        })
    )
      return "Enter complete http or https links, separated by commas.";
  }
  return "";
}
