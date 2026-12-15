Deliverable: game
Anchor: none

FRAME 480×160 px reference for the conveyor, 1440×900 for the responsive UI reference. Equipment pieces use 96×64 px. The smallest mineral must read at 14 px wide on a narrow display. Frontal camera.
OPENING VIEW Title and workshop illustration, followed by the tier-coloured augment cards and illustrated five-offer shop. The line frames the whole ten-stone queue before the crusher starts.
INPUT The approved home, line, shop and augment concepts govern materials, articulation, colours and screen layout. Gameplay uses randomised augments and purchased equipment. The home uses the original generated workshop illustration.
PLANES Flat muted green behind the conveyor, equipment and ore. Receiving bins sit below the line.
SHAPES Side-facing hopper outlet, crusher with a recessed throat, shared belt with a continuous chassis, ten irregular stones, four crystal silhouettes, receiving bins and equipment cards.
FORMS Beveled steel plates and enamel, circular rollers, vertical cylindrical pistons, slanted hopper walls, faceted ore, rounded layered malachite, cube pyrite and rhomboid calcite.
MATERIALS Petrol steel, warm cream casing, amber safety paint, chalky slate, violet crystal, banded jade and pale translucent stone. Use long banded plate seams and body-colour variations in the ore.
LIGHT Soft front-left illumination and amber highlights on the crusher. Compute equipment lighting from Pixelcore material and normal buffers during the art build.
MOTION One 60 Hz visual timeline. The hopper releases rocks one by one while the belt indexes them into a row of ten. After a brief pause they travel together toward the press. The piston retracts fully and accelerates into each stone. The impact and crack coincide before the fragments separate. Coins, quantity multipliers and the jackpot sign appear beside the press. The delivery pitch rises with each bin’s total quantity. Reduced motion retains ordering with a shorter feed and no flight arc.
PALETTE Cream, petrol, mint, amber, violet, jade, mineral white and charcoal. Use 5 ramp steps per material.
FORMAT Native offline browser prototype. Pixelcore procedural stages and individual equipment cutouts. Existing home illustration appears in the menu. No baked screenshots as playable UI. QA at 1440 px and 390 px, all ten raw stones present before first crack, no repeated sale nor timing-dependent revenue.

## Artwork and motion pass

FRAME 1366×820, 1440×900 and 390×844. New cards use 96×64 px art with 2 px key edges. The smallest gem has at least 14 px at regular UI scale.
OPENING VIEW Keep the workshop illustration still. Animate its foreground controls separately. Show the factory identity on the title, paperwork and delivery receipt.
INPUT Preserve the paper fan with lowered corners, approval stamp, descending chained shop and scene-free working line.
PLANES Quiet green enamel behind the machine, darker steel on the working plane, amber at the contact points. Keep the middle of the belt clear.
SHAPES Distinguish copying by paired shapes, refeeding by bent arrows, time by dials and increasing value by coin stacks. Use the same four gem silhouettes from the belt to the results.
FORMS Rounded hopper, bevelled jaws and faceplates, faceted crystals, layered relief for tools and gauges. Use silhouette and cutouts at thumbnail sizes.
MATERIALS Ink edges two native pixels deep on large props. Dark iron, enamel, paper and brass use five-tone ramps. A bolt head and horizontal edge echo the press.
LIGHT One upper left key (-.49, -.48, .73), cavity occlusion, small local lamps at the moving parts. Highlights belong to the surfaces nearest the contact.
MOTION Press impact, separate delivery and coin arrival on the same 60 Hz timeline. The jackpot delivery (normally tenth, eighth with early completion) has priority over later small payouts. Feedback lives on the object that caused it. No extra input lock during long chains.
PALETTE Petrol, cream and honey with mineral accents. Notes written in Korean stay live DOM text.
FORMAT Existing offline HTML. Check the title, papers, shop, ten-stone line, bins, jackpot and ending. No new game rules, probabilities or payouts.
