/**
 * Shared utility class for variant and product management
 */
class ProductVariantUtils {
  static normalizeString(s) {
    return s == null || s === "" ? null : String(s).trim().replace(/\s+/g, " ");
  }

  static getSelections(form) {
    return [0, 1, 2].map((i) => form.querySelector(`input[name="option-${i}"]:checked`)?.value);
  }

  static findMatchingVariant(product, sel) {
    return product.variants.find((v) => {
      const o1 = sel[0] == null || v.option1 == sel[0];
      const o2 = sel[1] == null || v.option2 == sel[1];
      const o3 = sel[2] == null || v.option3 == sel[2];
      return o1 && o2 && o3;
    });
  }

  static existsAvailableVariant(product, sel) {
    const s0 = this.normalizeString(sel[0]);
    const s1 = this.normalizeString(sel[1]);
    const s2 = this.normalizeString(sel[2]);

    return product.variants.some((v) => {
      if (!v.available) return false;
      const v1 = this.normalizeString(v.option1);
      const v2 = this.normalizeString(v.option2);
      const v3 = this.normalizeString(v.option3);
      const o1 = s0 == null || v1 === s0;
      const o2 = s1 == null || v2 === s1;
      const o3 = s2 == null || v3 === s2;
      return o1 && o2 && o3;
    });
  }

  static updateOptionAvailability(form, product, getSelectionsFn) {
    const sel = getSelectionsFn(form).map(this.normalizeString);

    const markGroup = (optIdx) => {
      form.querySelectorAll(`label.variant-label[data-option="${optIdx}"]`).forEach((label) => {
        const val = this.normalizeString(label.dataset.value);
        const canLead = product.variants.some((v) => {
          if (!v.available) return false;
          const vOpt = [this.normalizeString(v.option1), this.normalizeString(v.option2), this.normalizeString(v.option3)];
          for (let i = 0; i < 3; i++) {
            const want = i === optIdx ? val : sel[i];
            if (want != null && vOpt[i] !== want) return false;
          }
          return true;
        });
        label.classList.toggle("is-unavailable", !canLead);
      });
    };

    const hasColor = sel[0] != null;
    const hasSize = sel[1] != null;
    const hasOpt3 = sel[2] != null;

    if (hasColor || hasSize || hasOpt3) {
      markGroup(0);
      markGroup(1);
      markGroup(2);
      return;
    }

    form.querySelectorAll("label.variant-label").forEach((label) => {
      const idx = Number(label.dataset.option);
      const val = this.normalizeString(label.dataset.value);
      const trySel = [...sel];
      trySel[idx] = val;
      const canLead = this.existsAvailableVariant(product, trySel);
      label.classList.toggle("is-unavailable", !canLead);
    });
  }

  static productHasVariablePrice(product) {
    if (!product?.variants?.length) return false;
    const n = (v) => (typeof v.price === "string" ? parseInt(v.price, 10) : v.price) || 0;
    const p0 = n(product.variants[0]);
    for (const v of product.variants) {
      if (n(v) !== p0) return true;
    }
    return false;
  }

  /**
   * B2B quick view: strikethrough from b2b_data metafields (same priority as pdp-buybox / recommended card).
   */
  static getQuickViewB2BCompareCents(variant, variantData) {
    if (!variant) return null;
    const b2bPrice = typeof variant.price === "string" ? parseInt(variant.price, 10) : variant.price;
    const rca = variantData?.b2b_retail_compare_at_cents || 0;
    const rp = variantData?.b2b_retail_cents || 0;
    if (rca > b2bPrice) return rca;
    if (b2bPrice < rp && rp > 0) return rp;
    const cap = variant.compare_at_price;
    if (cap && (typeof cap === "string" ? parseInt(cap, 10) : cap) > b2bPrice) {
      return typeof cap === "string" ? parseInt(cap, 10) : cap;
    }
    return null;
  }

  static setAddToCartState(isAvailable, form) {
    const btn = form?.querySelector("[data-quick-add-btn]");
    const msg = document.querySelector("#quick-view-unavailable-msg");
    if (!btn) return;

    if (isAvailable) {
      btn.disabled = false;
      btn.setAttribute("aria-disabled", "false");
      btn.textContent = "Add to Cart";
      if (msg) msg.classList.add("hide");
      const bis = form.querySelector(".klaviyo-bis-trigger");
      if (bis) bis.classList.add("hide");
      btn.classList.remove("hide");
    } else {
      btn.disabled = true;
      btn.setAttribute("aria-disabled", "true");
      btn.textContent = "Selection Not Available";
      if (msg) msg.classList.remove("hide");
      const bis = form.querySelector(".klaviyo-bis-trigger");
      if (bis) {
        btn.classList.add("hide");
        bis.classList.remove("hide");
      }
    }
  }

  static updatePrice(variant, product) {
    const priceElement = document.querySelector("#quick-view-content [data-qv-product-price]");
    const comparePriceElement = document.querySelector("#quick-view-content [data-qv-compare-price]");
    if (!priceElement || !variant) return;

    const moneyFormat = window.theme?.moneyFormat || "${{amount}}";
    const fmt = (cents) => {
      if (typeof formatMoney === "function") return formatMoney(cents, moneyFormat);
      const n = (Number(cents) / 100).toFixed(2);
      return moneyFormat.replace("{{amount}}", n).replace("${", "$").replace("}", "");
    };

    priceElement.textContent = fmt(variant.price);

    if (comparePriceElement) {
      const b2bEl = document.querySelector("#quick-view-content .quick-view__price[data-b2b-pricing]");
      let compareCents = null;
      if (b2bEl) {
        let variantsData = null;
        const vdj = document.querySelector("#quick-view-content [data-variants-data-json]");
        if (vdj) {
          try {
            variantsData = JSON.parse(vdj.textContent);
          } catch (e) {
            /* ignore */
          }
        }
        const vd = variantsData && variantsData[variant.id];
        compareCents = ProductVariantUtils.getQuickViewB2BCompareCents(variant, vd);
      } else if (variant.compare_at_price && variant.compare_at_price > variant.price) {
        compareCents = variant.compare_at_price;
      }
      if (compareCents != null && compareCents > 0) {
        comparePriceElement.textContent = fmt(compareCents);
        comparePriceElement.style.display = "inline";
      } else {
        comparePriceElement.style.display = "none";
      }
    }
  }
}

/**
 * Shared utility class for vendor notes and promise date calculations
 */
class VendorNotesUtils {
  static updateVendorNotes(variant) {
    let variantsData = {};
    let vendor_notes_input = document.querySelector("#quick-view-content #atc-line-item-props #line-item_vendor-notes");
    let parent_line_properties = document.querySelector("#quick-view-content #atc-line-item-props");

    if (document.querySelector("#quick-view-content [data-variants-data-json]")) {
      variantsData = JSON.parse(document.querySelector("#quick-view-content [data-variants-data-json]").innerHTML);
    }

    if (!Object.keys(variantsData).length || !variant) {
      if (vendor_notes_input && parent_line_properties) {
        parent_line_properties.removeChild(vendor_notes_input);
      }
      return;
    }

    let vendor_notes = variantsData[variant.id]?.["vendor_notes"];
    if (vendor_notes != "" && vendor_notes != null) {
      if (!vendor_notes_input) {
        vendor_notes_input = document.createElement("input");
        vendor_notes_input.id = "line-item_vendor-notes";
        vendor_notes_input.value = vendor_notes;
        vendor_notes_input.name = "properties[_VENDOR Notes]";
        vendor_notes_input.type = "hidden";
        if (parent_line_properties) {
          parent_line_properties.appendChild(vendor_notes_input);
        }
      }
      vendor_notes_input.setAttribute("value", vendor_notes);
    } else {
      if (vendor_notes_input && parent_line_properties) {
        parent_line_properties.removeChild(vendor_notes_input);
      }
    }
  }

  static calculatePromiseDate(variant) {
    console.log(`variant >>> `, variant);
    let productTags = [];
    if (document.querySelector("#quick-view-content [data-product-tags-json]")) {
      productTags = JSON.parse(document.querySelector("#quick-view-content [data-product-tags-json]").innerHTML);
    }
    const isPreOrder = productTags.some((tag) => tag.toLowerCase() === "pre-order");

    let variantsData = {};
    if (document.querySelector("#quick-view-content [data-variants-data-json]")) {
      variantsData = JSON.parse(document.querySelector("#quick-view-content [data-variants-data-json]").innerHTML);
    }

    const variantData = variantsData[variant.id] || {};
    const shippingData = variantData.variant_shipping || {};
    console.log(`shippingData >>> `, shippingData);
    const warehouseData = variantData.variant_data || {};

    const backorderDate = shippingData.backorder_date;
    console.log(`backorderDate >>> `, backorderDate);
    const stockNotes = shippingData.stock_notes;
    const shipDateBegin = parseInt(shippingData.ship_date_begin) || 0;
    const shipDateEnd = parseInt(shippingData.ship_date_end) || 0;

    let warehouseFlorida = false;
    let warehouseUtah = false;
    let warehouseNewyork = false;
    let warehouseStock = false;
    let singleShipValue = false;

    let shipDateText;
    if (stockNotes || backorderDate) {
      shipDateText = "Usually ships in";
    } else {
      shipDateText = "Ships in";
    }

    let dateBeginning, dateEnding, rangeType;

    if (shipDateBegin >= 7 && shipDateEnd >= 14) {
      dateBeginning = Math.floor(shipDateBegin / 7);
      dateEnding = Math.floor(shipDateEnd / 7);
      if (dateBeginning === dateEnding) singleShipValue = true;
      rangeType = "weeks";
    } else {
      dateBeginning = shipDateBegin;
      dateEnding = shipDateEnd;
      if (dateBeginning === dateEnding) singleShipValue = true;
      rangeType = "business days";
      if (dateEnding === 1) rangeType = "business day";
    }

    let processedBackorderDate = backorderDate;

    console.log(`1 processedBackorderDate >>> `, processedBackorderDate);

    if (backorderDate === "-") {
      if (!stockNotes) {
        processedBackorderDate = false;
        shipDateText = "Ships in";
      }
    } else if (backorderDate && backorderDate.length > 6) {
      // Extract just the date part if it's a full timestamp (e.g., "2026-01-31 00:00:00 -0800")
      let dateOnly = backorderDate.split(" ")[0];

      if (dateOnly.includes("-")) {
        processedBackorderDate = dateOnly.replace(/-/g, "/");
      } else {
        processedBackorderDate = dateOnly;
      }

      const checkDates = processedBackorderDate.split("/");
      if (checkDates[0].length > 2) {
        const date = new Date(processedBackorderDate);
        if (!isNaN(date.getTime())) {
          processedBackorderDate =
            (date.getMonth() + 1).toString().padStart(2, "0") +
            "/" +
            date.getDate().toString().padStart(2, "0") +
            "/" +
            date.getFullYear();
        }
      }
    } else if (backorderDate && backorderDate.length <= 6) {
      processedBackorderDate = false;
    }

    console.log(`2 processedBackorderDate >>> `, processedBackorderDate);

    const warehouseNyCheck = warehouseData.in_stock_newyork === "true";
    const warehouseFlCheck = warehouseData.in_stock_florida === "true";
    const warehouseUtCheck = warehouseData.in_stock_utah === "true";

    if (warehouseNyCheck) {
      warehouseNewyork = true;
      warehouseStock = true;
      dateBeginning = 5;
      dateEnding = 7;
      rangeType = "business days";
      shipDateText = "Ships in ";
      singleShipValue = false;
    }

    if (!warehouseNewyork) {
      if (warehouseFlCheck) {
        warehouseFlorida = true;
        warehouseStock = true;
        dateBeginning = 5;
        dateEnding = 7;
        rangeType = "business days";
        shipDateText = "Ships in ";
        singleShipValue = false;
      }

      if (warehouseUtCheck) {
        warehouseUtah = true;
        warehouseStock = true;
        dateBeginning = 5;
        dateEnding = 7;
        rangeType = "business days";
        shipDateText = "Ships in ";
        singleShipValue = false;
      }
    }

    let promiseDate = "";

    if (!warehouseStock) {
      if (processedBackorderDate) {
        promiseDate += (isPreOrder ? "Pre-Order" : "Backordered") + ". Scheduled to ship by " + processedBackorderDate + ".";
      } else if (stockNotes) {
        promiseDate += stockNotes;
      }
    }

    if (warehouseStock) {
      promiseDate += "In Stock. ";
    }

    if (!shipDateText.includes("Usually")) {
      promiseDate += shipDateText + " ";
      if (!singleShipValue) {
        promiseDate += dateBeginning + "-";
      }
      promiseDate += dateEnding + " " + rangeType + ".";
    }

    if (!promiseDate.trim()) {
      if (variant.available) {
        promiseDate = "In Stock. Usually ships within 1-2 business days.";
      } else {
        promiseDate = "Out of Stock. Please check back later.";
      }
    }

    return promiseDate;
  }

  static updateLineItemProperties(variant) {
    this.updateVendorNotes(variant);

    const promiseDateInput = document.querySelector("#quick-view-content #atc-line-item-props #line-item_promise-date");
    if (promiseDateInput && variant) {
      let promiseDate = this.calculatePromiseDate(variant);
      promiseDateInput.value = promiseDate;
    }
  }
}

/**
 * Shared utility class for cart operations
 */
class CartUtils {
  static submitForm(form, button, cart) {
    if (!form) return;
    const config = fetchConfig("javascript");
    config.headers["X-Requested-With"] = "XMLHttpRequest";
    delete config.headers["Content-Type"];

    const formData = new FormData();

    const crosssellId = Number(form.querySelector('[name="id"]').value);
    const crosssellQty = Number(form.querySelector('[name="quantity"]').value || 1);

    formData.append("items[0][id]", crosssellId);
    formData.append("items[0][quantity]", crosssellQty);

    const lineItemProps = form.querySelector("#atc-line-item-props");
    let hasOrderTypeProperty = false;
    if (lineItemProps) {
      const propertyInputs = lineItemProps.querySelectorAll('input[name^="properties["]');
      propertyInputs.forEach((input) => {
        const m = input.name.match(/properties\[(.*?)\]/);
        const propertyName = m && m[1] ? m[1] : null;
        if (propertyName && input.value && input.value.trim() !== "") {
          formData.append(`items[0][properties][${propertyName}]`, input.value);
          if (propertyName === "_Order Type") {
            hasOrderTypeProperty = true;
          }
        }
      });
    }

    if (window.theme?.isB2B && !hasOrderTypeProperty) {
      formData.append("items[0][properties][_Order Type]", "B2B");
    }

    formData.append("items[0][properties][_type]", "crosssell");

    if (cart) {
      formData.append(
        "sections",
        cart.getSectionsToRender().map((section) => section.id)
      );
      formData.append("sections_url", window.location.pathname);
      cart.setActiveElement(document.activeElement);
    }

    button && (button.innerHTML = "Adding to cart");
    const isCartDrawer = button?.getAttribute("data-is-cart");

    config.body = formData;
    fetch(`${routes.cart_add_url}`, config)
      .then((response) => response.json())
      .then((response) => {
        if (response.status) {
          publish(PUB_SUB_EVENTS.cartError, {
            source: "product-form",
            productVariantId: formData.get("id"),
            errors: response.errors || response.description,
            message: response.message,
          });
          console.log("error = ", response.description);
          return;
        }
        cart?.renderContents(response);
      })
      .catch((e) => {
        if (button) button.innerHTML = "Add to cart";
        console.error(e);
        if (isCartDrawer != "1") document.body.classList.remove("overflow-hidden");
      })
      .finally(() => {
        if (button) button.innerHTML = "Add to cart";
        if (cart && cart.classList.contains("is-empty")) cart.classList.remove("is-empty");
        if (isCartDrawer != "1") document.body.classList.remove("overflow-hidden");
      });
  }
}

class CrossSellCartProducts extends HTMLElement {
  constructor() {
    super();
    this.selectBtns = this.querySelectorAll("[data-select-option]");
    this.addToBtns = this.querySelectorAll("[data-add-to-cart]");
    this.cart = this.closest("cart-drawer");
    this.product = null;
    this.isClicked = false;
    this.content = document.getElementById("quick-view-content");
    this.modal = document.getElementById("quick-view-modal");

    this.init();
    this.handleAccordions();
  }

  init() {
    this.selectBtns.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.preventDefault();

        const pHandle = button.getAttribute("data-product-id");
        if (pHandle) {
          fetch(`/products/${pHandle}?view=quick-view`)
            .then((res) => res.text())
            .then((html) => {
              const newEl = document.createElement("div");
              newEl.classList.add("quick-view-content");
              newEl.innerHTML = html;

              this.content.innerHTML = newEl.querySelector("#shopify-section-product-quick-view").innerHTML;
              this.modal.classList.remove("hidden");

              document.body.classList.add("overflow-hidden");
              this.initQuickViewLogic();
            });
        }
      });
    });

    this.addToBtns.forEach((button) => {
      button.addEventListener("click", () => {
        const form = button.closest(".product-item__content")?.querySelector(".recommended-product-form");
        CartUtils.submitForm(form, button, this.cart);
      });
    });

    const closer = document.getElementById("close-quick-view");
    if (closer) {
      closer.addEventListener("click", () => {
        this.modal.classList.add("hidden");
        document.body.classList.remove("overflow-hidden");
      });
    }
  }

  /* -------------------------------
   * Availability UI helpers
   * ------------------------------- */

  attachOptionChangeHandlers(form, product) {
    const variantIdInput = document.getElementById("selected-variant-id");
    const mainImage = document.querySelector("#quick-view-image img");

    const updateUIForSelection = () => {
      const sel = ProductVariantUtils.getSelections(form);
      const totalOptions = product.options?.length || 1;
      const fullPicked = sel.filter(Boolean).length === totalOptions;

      const exact = fullPicked ? ProductVariantUtils.findMatchingVariant(product, sel) : null;

      if (fullPicked) {
        if (exact && exact.available) {
          ProductVariantUtils.setAddToCartState(true, form);
          if (variantIdInput) variantIdInput.value = exact.id;
          VendorNotesUtils.updateLineItemProperties(exact);
          ProductVariantUtils.updatePrice(exact, product);
          if (mainImage && exact?.featured_image?.src) {
            mainImage.setAttribute("src", exact.featured_image.src);
            mainImage.setAttribute("srcset", "");
          }
        } else {
          ProductVariantUtils.setAddToCartState(false, form);
          if (variantIdInput && exact) variantIdInput.value = exact.id;
          if (mainImage && exact?.featured_image?.src) {
            mainImage.setAttribute("src", exact.featured_image.src);
            mainImage.setAttribute("srcset", "");
          }
        }
      }

      // Refresh which options can lead to an available variant (just visual)
      ProductVariantUtils.updateOptionAvailability(form, product, ProductVariantUtils.getSelections);
    };

    // Initial pass
    updateUIForSelection();

    // Bind changes
    form.querySelectorAll('input[type="radio"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        // Title “selected value” text
        radio
          .closest(".option-group")
          ?.querySelector(".option-group__title .selected-value")
          ?.replaceChildren(document.createTextNode(radio.value));

        // Visual “checked” state
        radio
          .closest(".option-group__values")
          ?.querySelectorAll("label.variant-label")
          .forEach((l) => l.classList.remove("checked"));
        radio.closest("label")?.classList.add("checked");

        updateUIForSelection();
      });
    });
  }

  /* -------------------------------
   * Accordion behavior
   * ------------------------------- */

  handleAccordions() {
    const accordionHeadings = this.querySelectorAll(".cart-drawer__cross-sell__tab");
    const accordionContents = this.querySelectorAll(".cart-drawer__cross-sell__content");

    accordionHeadings.forEach((heading) => {
      heading.addEventListener("click", () => {
        const headingTitle = heading.getAttribute("data-title");

        heading.classList.toggle("active");

        accordionContents.forEach((content) => {
          const contentTitle = content.getAttribute("data-title");
          if (contentTitle === headingTitle) {
            content.classList.toggle("active");
          } else {
            content.classList.remove("active");
          }
        });
      });
    });
  }

  /* -------------------------------
   * Quick view boot
   * ------------------------------- */

  initQuickViewLogic() {
    const product = JSON.parse(document.querySelector("#quick-view-content #product-info").innerHTML);
    const form = document.getElementById("quick-view-form");
    if (!form) return;

    // Image cleanup (since content is injected)
    const mainImage = document.querySelector("#quick-view-image img");
    const mainImageSources = document.querySelectorAll("#quick-view-image source");
    for (const imageSource of mainImageSources) imageSource.remove();
    if (mainImage) {
      mainImage.removeAttribute("srcset");
      mainImage.removeAttribute("data-srcset");
      mainImage.removeAttribute("data-src");
    }

    // Quick add button behavior
    const quickAddBtn = form.querySelector("[data-quick-add-btn]");
    if (quickAddBtn) {
      quickAddBtn.addEventListener("click", (e) => {
        e.preventDefault();
        CartUtils.submitForm(form, quickAddBtn, this.cart);
        this.modal.classList.add("hidden");
        document.body.classList.remove("overflow-hidden");
      });
    }

    // Prime UI for current variant
    const variantIdInput = document.getElementById("selected-variant-id");
    const currentVariant = product.variants.find((v) => v.id == variantIdInput?.value);
    if (currentVariant) {
      VendorNotesUtils.updateLineItemProperties(currentVariant);
      if (!ProductVariantUtils.productHasVariablePrice(product)) {
        ProductVariantUtils.updatePrice(currentVariant, product);
      }
    }

    // Drive availability visuals + gating (without disabling inputs)
    this.attachOptionChangeHandlers(form, product);
  }

  /* -------------------------------
   * Vendor notes + Promise date
   * ------------------------------- */

  updateVendorNotes(variant) {
    let variantsData = {};
    let vendor_notes_input = document.querySelector("#quick-view-content #atc-line-item-props #line-item_vendor-notes");
    let parent_line_properties = document.querySelector("#quick-view-content #atc-line-item-props");

    if (document.querySelector("#quick-view-content [data-variants-data-json]")) {
      variantsData = JSON.parse(document.querySelector("#quick-view-content [data-variants-data-json]").innerHTML);
    }

    if (!Object.keys(variantsData).length || !variant) {
      if (vendor_notes_input && parent_line_properties) {
        parent_line_properties.removeChild(vendor_notes_input);
      }
      return;
    }

    let vendor_notes = variantsData[variant.id]?.["vendor_notes"];
    if (vendor_notes != "" && vendor_notes != null) {
      if (!vendor_notes_input) {
        vendor_notes_input = document.createElement("input");
        vendor_notes_input.id = "line-item_vendor-notes";
        vendor_notes_input.value = vendor_notes;
        vendor_notes_input.name = "properties[_VENDOR Notes]";
        vendor_notes_input.type = "hidden";
        if (parent_line_properties) {
          parent_line_properties.appendChild(vendor_notes_input);
        }
      }
      vendor_notes_input.setAttribute("value", vendor_notes);
    } else {
      if (vendor_notes_input && parent_line_properties) {
        parent_line_properties.removeChild(vendor_notes_input);
      }
    }
  }

  updateLineItemProperties(variant) {
    // Update vendor notes
    this.updateVendorNotes(variant);

    // Update promise date (shipping time)
    const promiseDateInput = document.querySelector("#quick-view-content #atc-line-item-props #line-item_promise-date");
    if (promiseDateInput && variant) {
      let promiseDate = this.calculatePromiseDate(variant);
      promiseDateInput.value = promiseDate;
    }
  }

  calculatePromiseDate(variant) {
    // Product tags (for preorder)
    let productTags = [];
    if (document.querySelector("#quick-view-content [data-product-tags-json]")) {
      productTags = JSON.parse(document.querySelector("#quick-view-content [data-product-tags-json]").innerHTML);
    }
    const isPreOrder = productTags.some((tag) => tag.toLowerCase() === "pre-order");

    // Variant data from JSON
    let variantsData = {};
    if (document.querySelector("#quick-view-content [data-variants-data-json]")) {
      variantsData = JSON.parse(document.querySelector("#quick-view-content [data-variants-data-json]").innerHTML);
    }

    const variantData = variantsData[variant.id] || {};
    const shippingData = variantData.variant_shipping || {};
    const warehouseData = variantData.variant_data || {};

    // Shipping fields
    const backorderDate = shippingData.backorder_date;
    const stockNotes = shippingData.stock_notes;
    const shipDateBegin = parseInt(shippingData.ship_date_begin) || 0;
    const shipDateEnd = parseInt(shippingData.ship_date_end) || 0;

    // Init (mirroring PDP logic)
    let warehouseFlorida = false;
    let warehouseUtah = false;
    let warehouseNewyork = false;
    let warehouseStock = false;
    let singleShipValue = false;

    let shipDateText;
    if (stockNotes || backorderDate) {
      shipDateText = "Usually ships in";
    } else {
      shipDateText = "Ships in";
    }

    let dateBeginning, dateEnding, rangeType;

    if (shipDateBegin >= 7 && shipDateEnd >= 14) {
      dateBeginning = Math.floor(shipDateBegin / 7);
      dateEnding = Math.floor(shipDateEnd / 7);
      if (dateBeginning === dateEnding) singleShipValue = true;
      rangeType = "weeks";
    } else {
      dateBeginning = shipDateBegin;
      dateEnding = shipDateEnd;
      if (dateBeginning === dateEnding) singleShipValue = true;
      rangeType = "business days";
      if (dateEnding === 1) rangeType = "business day";
    }

    let processedBackorderDate = backorderDate;
    if (backorderDate === "-") {
      if (!stockNotes) {
        processedBackorderDate = false;
        shipDateText = "Ships in";
      }
    } else if (backorderDate && backorderDate.length > 6) {
      // Extract just the date part if it's a full timestamp (e.g., "2026-01-31 00:00:00 -0800")
      let dateOnly = backorderDate.split(" ")[0];

      if (dateOnly.includes("-")) {
        processedBackorderDate = dateOnly.replace(/-/g, "/");
      } else {
        processedBackorderDate = dateOnly;
      }

      const checkDates = processedBackorderDate.split("/");
      if (checkDates[0].length > 2) {
        const date = new Date(processedBackorderDate);
        if (!isNaN(date.getTime())) {
          processedBackorderDate =
            (date.getMonth() + 1).toString().padStart(2, "0") +
            "/" +
            date.getDate().toString().padStart(2, "0") +
            "/" +
            date.getFullYear();
        }
      }
    } else if (backorderDate && backorderDate.length <= 6) {
      processedBackorderDate = false;
    }

    const warehouseNyCheck = warehouseData.in_stock_newyork === "true";
    const warehouseFlCheck = warehouseData.in_stock_florida === "true";
    const warehouseUtCheck = warehouseData.in_stock_utah === "true";

    if (warehouseNyCheck) {
      warehouseNewyork = true;
      warehouseStock = true;
      dateBeginning = 5;
      dateEnding = 7;
      rangeType = "business days";
      shipDateText = "Ships in ";
      singleShipValue = false;
    }

    if (!warehouseNewyork) {
      if (warehouseFlCheck) {
        warehouseFlorida = true;
        warehouseStock = true;
        dateBeginning = 5;
        dateEnding = 7;
        rangeType = "business days";
        shipDateText = "Ships in ";
        singleShipValue = false;
      }

      if (warehouseUtCheck) {
        warehouseUtah = true;
        warehouseStock = true;
        dateBeginning = 5;
        dateEnding = 7;
        rangeType = "business days";
        shipDateText = "Ships in ";
        singleShipValue = false;
      }
    }

    let promiseDate = "";

    if (!warehouseStock) {
      if (processedBackorderDate) {
        promiseDate += (isPreOrder ? "Pre-Order" : "Backordered") + ". Scheduled to ship by " + processedBackorderDate + ".";
      } else if (stockNotes) {
        promiseDate += stockNotes;
      }
    }

    if (warehouseStock) {
      promiseDate += "In Stock. ";
    }

    if (!shipDateText.includes("Usually")) {
      promiseDate += shipDateText + " ";
      if (!singleShipValue) {
        promiseDate += dateBeginning + "-";
      }
      promiseDate += dateEnding + " " + rangeType + ".";
    }

    if (!promiseDate.trim()) {
      if (variant.available) {
        promiseDate = "In Stock. Usually ships within 1-2 business days.";
      } else {
        promiseDate = "Out of Stock. Please check back later.";
      }
    }

    // Debug
    // console.log('Shipping calculation for variant', variant.id, ':', {
    //   backorderDate,
    //   stockNotes,
    //   shipDateBegin,
    //   shipDateEnd,
    //   warehouseNyCheck,
    //   warehouseFlCheck,
    //   warehouseUtCheck,
    //   promiseDate
    // });

    return promiseDate;
  }
}

customElements.define("cross-sell-cart-products", CrossSellCartProducts);

class CrossSellProduct extends HTMLElement {
  constructor() {
    super();
    this.modal = document.getElementById("quick-view-modal");
    this.content = document.getElementById("quick-view-content");
    this.selectBtns = this.querySelectorAll("[data-select-option]");
    this.addToBtns = this.querySelectorAll("[data-add-to-cart]");
    this.cart = document.querySelector("cart-drawer");
    this.tabHeadings = this.querySelectorAll(".product-tab__heading");
    this.tabContents = this.querySelectorAll(".product-tab__content");

    this.product = null;
    this.init();
  }

  init() {
    this.slickInit();

    this.selectBtns.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.preventDefault();

        const pHandle = button.getAttribute("data-product-id");
        if (pHandle) {
          fetch(`/products/${pHandle}?view=quick-view`)
            .then((res) => res.text())
            .then((html) => {
              const newEl = document.createElement("div");
              newEl.classList.add("quick-view-content");
              newEl.innerHTML = html;

              this.content.innerHTML = newEl.querySelector("#shopify-section-product-quick-view").innerHTML;
              this.modal.classList.remove("hidden");

              document.body.classList.add("overflow-hidden");
              this.initQuickViewLogic();
            });
        }
      });
    });

    this.addToBtns.forEach((button) => {
      button.addEventListener("click", () => {
        const form = button.closest(".product-item__content")?.querySelector(".recommended-product-form");
        CartUtils.submitForm(form, button, this.cart);
      });
    });

    const closeBtn = document.getElementById("close-quick-view");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        this.modal.classList.add("hidden");
        document.body.classList.remove("overflow-hidden");
      });
    }

    const overlay = document.querySelector(".modal-content__overlay");
    if (overlay) {
      overlay.addEventListener("click", () => {
        this.modal.classList.add("hidden");
        document.body.classList.remove("overflow-hidden");
      });
    }

    this.tabHeadings.forEach((heading) => {
      heading.addEventListener("click", (e) => {
        e.preventDefault();
        const title = heading.getAttribute("data-title");

        this.tabHeadings.forEach((rmItem) => rmItem.classList.remove("active"));
        heading.classList.add("active");

        this.tabContents.forEach((content) => {
          const content_title = content.getAttribute("data-title");
          if (content_title === title) {
            content.classList.remove("hidden");
          } else {
            content.classList.add("hidden");
          }
        });
      });
    });
  }

  /* -------------------------------
   * Quick view boot
   * ------------------------------- */

  initQuickViewLogic() {
    const product = JSON.parse(document.querySelector("#quick-view-content #product-info").innerHTML);
    const form = document.getElementById("quick-view-form");
    if (!form) return;

    // Optional: keep a reference if needed elsewhere
    this.product = product;

    // Image cleanup (since content is injected)
    const mainImage = document.querySelector("#quick-view-image img");
    const mainImageSources = document.querySelectorAll("#quick-view-image source");
    for (const imageSource of mainImageSources) imageSource.remove();
    if (mainImage) {
      mainImage.removeAttribute("srcset");
      mainImage.removeAttribute("data-srcset");
      mainImage.removeAttribute("data-src");
    }

    // Quick add button behavior
    const quickAddBtn = form.querySelector("[data-quick-add-btn]");
    if (quickAddBtn) {
      quickAddBtn.addEventListener("click", (e) => {
        e.preventDefault();
        CartUtils.submitForm(form, quickAddBtn, this.cart);
        this.modal.classList.add("hidden");
        document.body.classList.remove("overflow-hidden");
      });
    }

    // Prime UI for current variant
    const variantIdInput = document.getElementById("selected-variant-id");
    const currentVariant = product.variants.find((v) => v.id == variantIdInput?.value);
    if (currentVariant) {
      VendorNotesUtils.updateLineItemProperties(currentVariant);
      if (!ProductVariantUtils.productHasVariablePrice(product)) {
        ProductVariantUtils.updatePrice(currentVariant, product);
      }
    }

    // Create custom getSelections for CrossSellProduct (uses different input naming)
    const getSelectionsForCrossSell = (form) => {
      const names = [...new Set([...form.querySelectorAll('input[type="radio"][name^="option-"]')].map((i) => i.name))];
      return names
        .sort((a, b) => parseInt(a.split("-")[1]) - parseInt(b.split("-")[1]))
        .map((name) => form.querySelector(`input[type="radio"][name="${name}"]:checked`)?.value);
    };

    // Attach option change handlers with custom selection method
    this.attachOptionChangeHandlers(form, product, getSelectionsForCrossSell);
  }

  attachOptionChangeHandlers(form, product, getSelectionsFn = ProductVariantUtils.getSelections) {
    const variantIdInput = document.getElementById("selected-variant-id");
    const mainImage = document.querySelector("#quick-view-image img");

    const updateUIForSelection = () => {
      const sel = getSelectionsFn(form);
      const totalOptions = product.options?.length || sel.filter(Boolean).length || 1;
      const fullPicked = sel.filter(Boolean).length === totalOptions;

      const exact = fullPicked ? ProductVariantUtils.findMatchingVariant(product, sel) : null;

      if (fullPicked) {
        if (exact && exact.available) {
          ProductVariantUtils.setAddToCartState(true, form);
          if (variantIdInput) variantIdInput.value = exact.id;
          VendorNotesUtils.updateLineItemProperties(exact);
          ProductVariantUtils.updatePrice(exact, product);
          if (mainImage && exact?.featured_image?.src) {
            mainImage.setAttribute("src", exact.featured_image.src);
            mainImage.setAttribute("srcset", "");
          }
        } else {
          ProductVariantUtils.setAddToCartState(false, form);
          if (variantIdInput && exact) variantIdInput.value = exact.id;
          if (mainImage && exact?.featured_image?.src) {
            mainImage.setAttribute("src", exact.featured_image.src);
            mainImage.setAttribute("srcset", "");
          }
        }
      }

      ProductVariantUtils.updateOptionAvailability(form, product, getSelectionsFn);
    };

    // Initial pass
    updateUIForSelection();

    // Bind change events and keep title/checked styling in sync
    form.querySelectorAll('input[type="radio"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        radio
          .closest(".option-group")
          ?.querySelector(".option-group__title .selected-value")
          ?.replaceChildren(document.createTextNode(radio.value));

        radio
          .closest(".option-group__values")
          ?.querySelectorAll("label.variant-label")
          .forEach((l) => l.classList.remove("checked"));
        radio.closest("label")?.classList.add("checked");

        updateUIForSelection();
      });
    });
  }

  /* -------------------------------
   * Sliders
   * ------------------------------- */

  slickInit() {
    const sliders = document.querySelectorAll("#swiper-list");
    sliders.forEach((slider) => {
      $(slider).slick({
        slidesToShow: 4,
        slidesToScroll: 1,
        infinite: false,
        arrows: true,
        prevArrow: '<button type="button" class="slick-prev swiper-button-prev">Previous</button>',
        nextArrow: '<button type="button" class="slick-next swiper-button-next">Next</button>',
        responsive: [
          {breakpoint: 1024, settings: {slidesToShow: 3, slidesToScroll: 1}},
          {breakpoint: 768, settings: {slidesToShow: 2, slidesToScroll: 1}},
          {breakpoint: 480, settings: {slidesToShow: 1, slidesToScroll: 1}},
        ],
      });
    });

    const groupSliders = document.querySelectorAll("#swiper-group-list");
    groupSliders.forEach((slider) => {
      $(slider).slick({
        slidesToShow: 2.7,
        slidesToScroll: 1,
        infinite: false,
        arrows: true,
        prevArrow: '<button type="button" class="slick-prev swiper-button-prev">Previous</button>',
        nextArrow: '<button type="button" class="slick-next swiper-button-next">Next</button>',
        responsive: [
          {breakpoint: 1024, settings: {slidesToShow: 2.5, slidesToScroll: 1}},
          {breakpoint: 768, settings: {slidesToShow: 2, slidesToScroll: 1}},
          {breakpoint: 480, settings: {slidesToShow: 1.5, slidesToScroll: 1}},
        ],
      });
    });
  }
}

customElements.define("cross-sell-product", CrossSellProduct);
