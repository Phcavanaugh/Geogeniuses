# Genetics

## Traits
46 inheritable traits in five groups (body, mind, behaviour, biology, environment), each 0–100,
defined in `shared/config/traits.json` with a default mean/range, benefit, trade-off and point weight.
They are fictional game attributes, not a model of human genetics.

## Founders
For each trait the player sets a mean and a variation (half-width). A founder's value is drawn from a normal
distribution with SD = range × 0.25, truncated to the range (`Rng.truncNormal`).

## Genome model (default: `"model": "loci"`)
Each trait has L = 4 loci, each with two alleles (diploid) — 8 alleles per trait, 368 per person.
An allele is a signed contribution on the phenotype scale; the trait's genetic value is the **sum** of its
8 alleles, and the expressed value is that sum plus a little developmental noise (SD 1), clamped to 0–100
and fixed for life.

Founder alleles are spread around value/8 with SD chosen so that, once loci recombine over generations, the
population variance stays roughly the founders' variance (σ_within = σ·√(1 − 1/n)).

**Inheritance:** at every locus the child receives one allele chosen at random from each parent.
This gives siblings real differences (Mendelian segregation), children that resemble the midparent, and
variance that does not decay under random mating.

**Mutation:** each allele has a small chance (0.4% × mutation-rate factor) of a small shift (SD 2) and a rare
chance (0.04% × factor) of a large shift (SD 12). The factor is 0.25–1.75 from the parents' average
*mutation rate* trait — so mutation rate itself is heritable and can evolve. Mutations are symmetric, so they
add variation without pushing averages up or down.

Founder ranges never limit descendants: only the 0–100 phenotype clamp applies.

## Why not the simple formula?
The spec's starting formula `child = A·W + B·(1−W) + noise` is implemented as `"model": "blend"` for comparison.
Averaging halves variance every generation unless noise refills it, so diversity collapses toward a single
value. The test *"the plain averaging formula collapses diversity"* demonstrates this (SD falls below half
of the founders' within 60 generations); the locus model keeps it.

## Tested properties (`tests/genetics.test.ts`)
| Property | Test |
|---|---|
| Founders follow the chosen mean and stay in range | 2,000 founders, mean within ±2 |
| No drift toward 50, no collapse, no inflation | 300 generations, N = 400, random mating: means move < 8, SD stays > 45% of start, average of all traits within ±4 of 50 |
| Averaging collapses diversity | blend model SD < 50% after 60 generations |
| Siblings similar but distinct | 200 siblings: mean within 3 of midparent, SD between 1 and 12, all unique |
| Rare outliers | values beyond the founders' ±15 range appear within 40 generations |
| Selection works only through reproduction | top-half survivors for 20 generations raise cold tolerance > +15; unselected traits stay within ±6 |
| Cross-population children | children of size-80 × size-20 parents average 42–58 |

## Selection in the full simulation
Nothing in the simulation edits genes. Traits change because they alter survival and reproduction:
cold tolerance and body size reduce cold damage, fertility and drive change births, parental instinct changes
childhood survival, metabolism and efficiency change famine survival, risk tolerance and curiosity change
accident rates, aggression causes quarrels, and so on. The genetics dashboard shows every trait's mean and SD
against the founders.

## Point-buy (`shared/config/points.json`)
Raising a mean costs `2 × (Δ/10)^1.6 × weight`; lowering refunds `1 × (Δ/10) × weight`, with total refunds
capped at 12; narrowing the range costs 0.6 per 10 points of width, widening 0.3. Budget 30. Superlinear costs
make one- or two-trait extremes expensive; capped refunds stop dump-stat builds. Optional in Free Play.

## Rare mutations
Twenty in total: the original ten plus fleetfoot, frostheart, ironhide, dreamweaver, springstep, desert bloom,
honeyheart, sparkmind, stonebelly and quickbloom (each with a real downside).
`shared/genetics/mutations.ts`, data in `shared/config/mutations.json`. Each mutation is one locus with two copies
(0 normal, 1 mutant). At birth the child takes one copy from each parent, then each copy can mutate fresh with the
mutation's chance (×10 under a Mutation storm). Dominant mutations show with one copy; recessive ones need two, so
carriers pass them on invisibly. Expressed mutations add their trait shifts (for example Giant: body size +22,
strength +14) to the child's phenotype and switch on special effects read by the simulation (twins, triple healing,
+20 years lifespan, fire immunity, food from summer sun, four times the knowledge). Tested: recessive needs two copies,
dominant one; a heterozygous parent passes a dominant mutation to about half of the children.
Divine powers can add mutations (*Rare gift*) or raise one trait in a person's alleles (*Bless a bloodline*); both are
heritable because they change the genome, not just the phenotype.
