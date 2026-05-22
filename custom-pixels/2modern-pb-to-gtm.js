// 'GTM-K35SXD7' 2Modern GTM

// LOAD GTM
(function (w, d, s, l, i) {
  w[l] = w[l] || [];
  w[l].push({"gtm.start": new Date().getTime(), event: "gtm.js"});
  var f = d.getElementsByTagName(s)[0],
    j = d.createElement(s),
    dl = l != "dataLayer" ? "&l=" + l : "";
  j.async = true;
  j.src = "https://www.googletagmanager.com/gtm.js?id=" + i + dl;
  f.parentNode.insertBefore(j, f);
})(window, document, "script", "dataLayer", "GTM-K35SXD7");

console.log("[PIXEL] GTM requested");

// EVENTS
analytics.subscribe("checkout_completed", async (event) => {
  console.log("[PIXEL] checkout_completed received", event);

  // window.dataLayer = window.dataLayer || [];
  // window.dataLayer.push({
  //   event: 'pb_checkout_started',
  //   source: 'shopify_custom_pixel',
  //   checkout_token: event?.data?.checkout?.token || null,
  //   ts: Date.now()
  // });

  // Custom calculation for PB Value
  // 1. "pbtotal" is now "pbitems"
  let pbitems = 0;

  // Safety check to ensure event data has correct structure
  if (event.data && event.data.checkout && event.data.checkout.lineItems) {
    const lineItems = event.data.checkout.lineItems;
    console.log("[PIXEL - PBNO] Processing line items:", lineItems);

    // Loop through each line item in checkout
    lineItems.forEach((lineItem) => {
      // Find '_pbno' property
      const pbnoProperty = lineItem.properties.find((prop) => prop.key === "_pbno");
      const quantity = lineItem.quantity;

      // Check if '_pbno' property found on this line item
      if (pbnoProperty) {
        const pbnoValueString = pbnoProperty.value;

        console.log(
          `[PIXEL - PBNO] Found: Variant ID ${lineItem.variant.id}, Quantity: ${quantity}, PBNO: "${pbnoValueString}"`,
        );

        // Convert PBNO value to a number
        const pbnoValueNumber = parseFloat(pbnoValueString);

        // Make sure the number conversion was successful
        if (!isNaN(pbnoValueNumber)) {
          // If conversion was successful, calculate and add to pbitems
          pbitems += pbnoValueNumber * quantity;
        } else {
          // If not, skip
          console.warn(`[PIXEL - PBNO] PBNO "${pbnoValueString}" is not a valid number. Skipping.`);
        }
      } else {
        // This is your fallback logic, now correctly adding to "pbitems"
        console.log(`[PIXEL - PBNO] Missing _pbno for Variant ID ${lineItem.variant.id}. Creating fallback.`);

        // PB Variables - SEE DOCUMENTATION
        const pbFactor = parseFloat(atob("MC43"));
        const pbModifier = parseInt(String.fromCharCode(50, 53));

        // Get the variant's PRICE and run THIS math
        const price = lineItem.variant.price.amount;
        const factoredValue = price * pbFactor * pbModifier;

        console.log(
          `[PIXEL - PBNO] Fallback Calculation: (${price} * ${pbFactor}) * ${pbModifier} = ${factoredValue.toFixed(2)}`,
        );

        // USE the factoredValue for the missing _pbno and ADD it to the pbitems
        pbitems += factoredValue * quantity;
      }
    });
  }

  // Log the sum of the line item properties
  console.log(`[PIXEL - PBNO] Intermediate pbitems total: ${pbitems.toFixed(2)}`);

  // NEW: This block performs the new calculations you requested.
  let pbtotal = 0;
  if (event.data && event.data.checkout && event.data.checkout.subtotalPrice) {
    // 2. Query Shopify for the current cart's SUBTOTAL
    const subtotal = parseFloat(event.data.checkout.subtotalPrice.amount);

    // 3. MULTIPLY the subtotal by pbModifier and set the result as variable pbcart
    const pbModifier = parseInt(String.fromCharCode(50, 53)); // This is 25
    const pbcart = subtotal * pbModifier;

    // 4. FINALLY, subtract pbitems from pbcart and set that result as pbtotal
    pbtotal = pbcart - pbitems;

    // NEW: All values in this log are now formatted to 2 decimal places for clarity.
    console.log(
      `[PIXEL - PBNO] subtotal: ${subtotal.toFixed(2)}, pbcart: ${pbcart.toFixed(2)}, pbitems: ${pbitems.toFixed(2)}`,
    );
  }

  // Make sure 'pbtotal' holds the final calculated sum
  console.log(`%c[PIXEL - PBNO] Final pbtotal: ${pbtotal.toFixed(2)}`, "color: green; font-weight: bold;");

  // 5. Send THAT pbtotal to the datalayer
  if (pbtotal > 0) {
    window.dataLayer = window.dataLayer || [];
    // This line already correctly formats the final value, so it remains unchanged.
    const encodedPbTotal = "pb" + pbtotal.toFixed(2);

    await browser.cookie.set("pbtotal_encoded", pbtotalEncoded);

    window.dataLayer.push({
      event: "pbtotal_push",
      pbtotal: encodedPbTotal,
    });

    console.log("[PIXEL - PBNO] Pushed to dataLayer:", {event: "pbtotal_push", pbtotal: encodedPbTotal});
  }

  console.log("[PIXEL] PB Total pushed");
});
