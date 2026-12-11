/**
 * Playbook rule matcher per SPEC §5.10 and R7.
 * Returns null if there are no active conditions.
 */
export function recommend(activeConditions, playbook) {
  if (!Array.isArray(activeConditions) || activeConditions.length === 0) {
    return null;
  }

  const rules = Array.isArray(playbook?.rules) ? playbook.rules : [];
  const activeSignals = new Set(activeConditions.map((c) => c.signal_type));

  const matched = rules
    .map((rule, index) => ({ rule, index }))
    .filter(
      ({ rule }) =>
        rule.id !== 'generic' &&
        Array.isArray(rule.match_all) &&
        rule.match_all.length > 0 &&
        rule.match_all.every((sig) => activeSignals.has(sig))
    )
    .sort((a, b) => {
      const lenDiff = b.rule.match_all.length - a.rule.match_all.length;
      if (lenDiff !== 0) return lenDiff;
      return a.index - b.index;
    })
    .map(({ rule }) => rule);

  let selected = matched;
  if (selected.length === 0) {
    const genericRule = rules.find((r) => r.id === 'generic');
    selected = genericRule ? [genericRule] : [];
  }

  const seenSteps = new Set();
  const steps = [];
  for (const rule of selected) {
    for (const step of rule.steps || []) {
      if (!seenSteps.has(step)) {
        seenSteps.add(step);
        steps.push(step);
      }
    }
  }

  return {
    label: playbook?.label || 'Illustrative playbook — not a certified safety procedure',
    matched_rules: selected.map((r) => ({
      id: r.id,
      title: r.title,
      basis: r.basis,
    })),
    steps,
  };
}
