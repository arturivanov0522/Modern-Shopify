class UpsellProducts extends HTMLElement {
  constructor() {
    super();
    this.selectBtns = this.querySelectorAll("[data-select-option]");
    this.singleVariantBtns = this.querySelectorAll(
      "[data-upsell-single-variant]"
    );
    this.cart = this.closest("cart-drawer");
    this.product = null;
    this.isClicked = false;
    this.content = document.getElementById("quick-view-content");
    this.modal = document.getElementById("quick-view-modal");

    this.init();
  }

  init() {
    this.selectBtns.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.preventDefault();
        const actionsEl = e.currentTarget.closest(".pdp-upsell__actions");

        // Check if already selected - if so, deselect
        if (actionsEl.classList.contains("selected")) {
          const pHandle = button.getAttribute("data-product-id");
          this.deselectUpsell(pHandle, actionsEl);
          return;
        }

        // Store reference to current button for use in quick view
        this.currentSelectBtn = actionsEl;
        
        // Open quick view modal
        const pHandle = button.getAttribute("data-product-id");
        if (pHandle) {
          actionsEl.classList.add("active");
          this.openQuickView(pHandle);
        }
      });
    });

    this.singleVariantBtns.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.preventDefault();
        const actionsEl = e.currentTarget.closest(".pdp-upsell__actions");
        const form = e.currentTarget.closest(".upsell-single-product-form");

        // Check if already selected - if so, deselect
        if (actionsEl.classList.contains("selected")) {
          const variantId = form.querySelector('[name="variant_id"]').value;
          this.deselectUpsellByVariantId(variantId, actionsEl);
          return;
        }

        actionsEl.classList.add("active");

        this.submitForm(form, button);
      });
    });

    // Setup modal close handlers
    this.setupModalCloseHandlers();
  }

  /**
   * Setup close handlers for the quick view modal
   */
  setupModalCloseHandlers() {
    const closeBtn = document.getElementById("close-quick-view");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        this.closeQuickView();
      });
    }

    const overlay = document.querySelector(".modal-content__overlay");
    if (overlay) {
      overlay.addEventListener("click", () => {
        this.closeQuickView();
      });
    }
  }

  /**
   * Open quick view modal for a product
   */
  openQuickView(productHandle) {
    fetch(`/products/${productHandle}?view=quick-view`)
      .then((res) => res.text())
      .then((html) => {
        const newEl = document.createElement("div");
        newEl.classList.add("quick-view-content");
        newEl.innerHTML = html;

        const quickViewSection = newEl.querySelector("#shopify-section-product-quick-view");
        if (quickViewSection && this.content) {
          this.content.innerHTML = quickViewSection.innerHTML;
        } else if (this.content) {
          this.content.innerHTML = newEl.innerHTML;
        }

        if (this.modal) {
          this.modal.classList.remove("hidden");
          document.body.classList.add("overflow-hidden");
        }

        this.initQuickViewLogic();
      })
      .catch((err) => {
        console.error("Error loading quick view:", err);
        if (this.currentSelectBtn) {
          this.currentSelectBtn.classList.remove("active");
        }
      });
  }

  /**
   * Close quick view modal
   */
  closeQuickView() {
    if (this.modal) {
      this.modal.classList.add("hidden");
      document.body.classList.remove("overflow-hidden");
    }
    // Remove active state if not selected
    if (this.currentSelectBtn && !this.currentSelectBtn.classList.contains("selected")) {
      this.currentSelectBtn.classList.remove("active");
    }
  }

  /**
   * Initialize quick view modal logic for variant selection
   */
  initQuickViewLogic() {
    const productInfoEl = document.querySelector("#quick-view-content #product-info");
    const form = document.getElementById("quick-view-form");
    const viewDetailsLink = document.querySelector("#quick-view-content .view-details");
    if (viewDetailsLink) {
      viewDetailsLink.style.display = "none";
    }
    
    if (!productInfoEl) return;
    
    const product = JSON.parse(productInfoEl.innerHTML);
    
    // Image cleanup (since content is injected)
    const mainImage = document.querySelector("#quick-view-image img");
    const mainImageSources = document.querySelectorAll("#quick-view-image source");
    for (const imageSource of mainImageSources) imageSource.remove();
    if (mainImage) {
      mainImage.removeAttribute("srcset");
      mainImage.removeAttribute("data-srcset");
      mainImage.removeAttribute("data-src");
    }

    if (!form) {
      // Simple product without variants - use recommended-product-form
      const simpleForm = document.querySelector("#quick-view-content .recommended-product-form");
      if (simpleForm) {
        const submitBtn = simpleForm.querySelector('button[type="submit"]');
        if (submitBtn) {
          // Change button text for upsell context
          submitBtn.textContent = "Select Add On";
          submitBtn.addEventListener("click", (e) => {
            e.preventDefault();
            this.handleQuickViewSubmit(simpleForm, product.variants[0]);
          });
        }
      }
      return;
    }

    // Quick add button behavior for variant products
    const quickAddBtn = form.querySelector("[data-quick-add-btn]");
    if (quickAddBtn) {
      // Change button text for upsell context - will be updated by attachOptionChangeHandlers
      quickAddBtn.dataset.upsellMode = "true";
      
      quickAddBtn.addEventListener("click", (e) => {
        e.preventDefault();
        const variantIdInput = document.getElementById("selected-variant-id");
        const currentVariant = product.variants.find((v) => v.id == variantIdInput?.value);
        if (currentVariant) {
          this.handleQuickViewSubmit(form, currentVariant);
        }
      });
    }

    // Setup variant option change handlers (will update button text appropriately)
    this.attachOptionChangeHandlers(form, product);
  }

  /**
   * Handle form submission from quick view modal
   */
  handleQuickViewSubmit(form, variant) {
    if (!variant) return;

    // Get variant shipping data from the variants data JSON
    let variantsData = {};
    const variantsDataEl = document.querySelector("#quick-view-content [data-variants-data-json]");
    if (variantsDataEl) {
      try {
        variantsData = JSON.parse(variantsDataEl.innerHTML);
      } catch (e) {
        console.error("Error parsing variants data:", e);
      }
    }

    const variantData = variantsData[variant.id] || {};
    const shippingData = variantData.variant_shipping || {};
    
    // Get shipping metafield values
    const shipDateBegin = shippingData.ship_date_begin || "";
    const shipDateEnd = shippingData.ship_date_end || "";
    const backorderDate = shippingData.backorder_date || "";

    // Build form data for the upsell
    const formData = new FormData();
    formData.append("items[0][id]", variant.id);
    formData.append("items[0][quantity]", 1);

    // Get line item properties from quick view form
    const lineItemProps = form.querySelector("#atc-line-item-props");
    let promiseDate = "";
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
          
          if (propertyName === "Shipping Time") {
            promiseDate = input.value;
          }
        }
      });
    }

    if (window.theme?.isB2B && !hasOrderTypeProperty) {
      formData.append("items[0][properties][_Order Type]", "B2B");
    }

    // Tag as upsell
    formData.append("items[0][properties][Bundled With]", this.dataset.baseProduct);
    formData.append("items[0][properties][_grouped_id]", this.dataset.baseProduct);
    formData.append("items[0][properties][_type]", "bundle");

    // Add timestamp
    const timestamp = localStorage.getItem('bundle_ts');
    formData.append("items[0][properties][_ts]", timestamp);

    // Get variant price
    const upsellPrice = variant.price || 0;

    // Dispatch upsell event to main product form
    const mainPF = document.querySelector('product-form[data-accept-upsell="true"]');
    if (mainPF) {
      mainPF.dispatchEvent(
        new CustomEvent("upsell:formdata", {
          detail: {
            formData,
            timestamp,
            price: upsellPrice,
            variantId: variant.id,
            shipDateEnd: parseInt(shipDateEnd) || 0,
            promiseDate: promiseDate,
          },
          bubbles: true,
        })
      );
    }

    // Mark the upsell button as selected and store variant shipping data
    if (this.currentSelectBtn) {
      this.currentSelectBtn.classList.add("selected");
      this.currentSelectBtn.classList.remove("active");
      this.currentSelectBtn.dataset.selectedVariantId = variant.id;
      this.currentSelectBtn.dataset.selectedPrice = upsellPrice;
      this.currentSelectBtn.dataset.selectedShipDateBegin = shipDateBegin;
      this.currentSelectBtn.dataset.selectedShipDateEnd = shipDateEnd;
      this.currentSelectBtn.dataset.selectedBackorderDate = backorderDate;
      
      // Update the upsell item image to match the selected variant
      this.updateUpsellItemImage(variant);
    }

    // Close the modal
    this.closeQuickView();
  }

  /**
   * Attach option change handlers for variant selection in quick view
   */
  attachOptionChangeHandlers(form, product) {
    const optionInputs = form.querySelectorAll('.option-group input[type="radio"]');
    const variantIdInput = document.getElementById("selected-variant-id");
    const quickAddBtn = form.querySelector("[data-quick-add-btn]");
    const unavailableMsg = document.getElementById("quick-view-unavailable-msg");
    
    // Helper to get current selections
    const getSelections = () => {
      const sel = [];
      form.querySelectorAll('.option-group').forEach((group, idx) => {
        const checked = group.querySelector('input[type="radio"]:checked');
        sel[idx] = checked ? checked.value.trim().toLowerCase() : null;
      });
      return sel;
    };

    // Helper to find matching variant
    const findMatchingVariant = (selections) => {
      return product.variants.find((v) => {
        return v.options.every((opt, i) => {
          return selections[i] === null || opt.trim().toLowerCase() === selections[i];
        });
      });
    };

    // Update UI based on selection
    const updateUI = () => {
      const selections = getSelections();
      
      // Check if all options have been selected
      const allOptionsSelected = selections.every((sel) => sel !== null);
      const matchedVariant = allOptionsSelected ? findMatchingVariant(selections) : null;
      
      // Update selected value displays
      form.querySelectorAll('.option-group').forEach((group, idx) => {
        const checked = group.querySelector('input[type="radio"]:checked');
        const selectedValueEl = group.querySelector('.selected-value');
        if (selectedValueEl && checked) {
          selectedValueEl.textContent = checked.value;
        }
      });

      // Update variant labels (checked state)
      optionInputs.forEach((input) => {
        const label = input.closest('label');
        if (label) {
          if (input.checked) {
            label.classList.add('is-selected');
          } else {
            label.classList.remove('is-selected');
          }
        }
      });

      // Check if we're in upsell mode
      const isUpsellMode = quickAddBtn?.dataset.upsellMode === "true";
      
      if (matchedVariant && matchedVariant.available) {
        // Variant is available
        if (variantIdInput) variantIdInput.value = matchedVariant.id;
        if (quickAddBtn) {
          quickAddBtn.disabled = false;
          quickAddBtn.textContent = isUpsellMode ? "Select Add On" : "Add to Cart";
        }
        if (unavailableMsg) unavailableMsg.classList.add("hide");

        // Update price
        this.updateQuickViewPrice(matchedVariant, product);
        
        // Update quick view modal image
        this.updateQuickViewImage(matchedVariant);
        
        // Also update the upsell item image on the PDP in real-time
        this.updateUpsellItemImage(matchedVariant);
        
      } else if (matchedVariant && !matchedVariant.available) {
        // Variant exists but is unavailable
        if (variantIdInput) variantIdInput.value = matchedVariant.id;
        if (quickAddBtn) {
          quickAddBtn.disabled = true;
          quickAddBtn.textContent = "Sold Out";
        }
        if (unavailableMsg) unavailableMsg.classList.remove("hide");
      } else {
        // No matching variant
        if (quickAddBtn) {
          quickAddBtn.disabled = true;
          quickAddBtn.textContent = "Make a Selection";
        }
      }
    };

    // Add event listeners to all option inputs
    optionInputs.forEach((input) => {
      input.addEventListener("change", updateUI);
    });

    // Initial UI update
    updateUI();
  }

  /**
   * Update price display in quick view
   */
  updateQuickViewPrice(variant, product) {
    const priceEl = document.querySelector("#quick-view-content [data-qv-product-price]");
    const comparePriceEl = document.querySelector("#quick-view-content [data-qv-compare-price]");
    const b2bEl = document.querySelector("#quick-view-content .quick-view__price[data-b2b-pricing]");
    let variantsData = null;
    const vdj = document.querySelector("#quick-view-content [data-variants-data-json]");
    if (vdj) {
      try {
        variantsData = JSON.parse(vdj.textContent);
      } catch (e) {
        /* ignore */
      }
    }

    if (priceEl && variant.price) {
      priceEl.textContent = this.formatMoney(variant.price);
    }

    if (comparePriceEl) {
      let compareCents = null;
      if (b2bEl && typeof ProductVariantUtils !== "undefined" && ProductVariantUtils.getQuickViewB2BCompareCents) {
        compareCents = ProductVariantUtils.getQuickViewB2BCompareCents(variant, variantsData && variantsData[variant.id]);
      } else if (variant.compare_at_price && variant.compare_at_price > variant.price) {
        compareCents = variant.compare_at_price;
      }
      if (compareCents != null && compareCents > 0) {
        comparePriceEl.textContent = this.formatMoney(compareCents);
        comparePriceEl.style.display = "";
      } else {
        comparePriceEl.textContent = "";
        comparePriceEl.style.display = "none";
      }
    }
  }

  /**
   * Update image in quick view
   */
  updateQuickViewImage(variant) {
    if (!variant.featured_image) return;
    
    const mainImage = document.querySelector("#quick-view-image img");
    if (mainImage) {
      mainImage.src = variant.featured_image.src;
    }
  }

  /**
   * Update the upsell item image on the PDP when variant is selected
   */
  updateUpsellItemImage(variant) {
    if (!variant.featured_image || !this.currentSelectBtn) return;
    
    // Find the parent upsell product container
    const upsellProduct = this.currentSelectBtn.closest(".pdp-upsell__product");
    if (!upsellProduct) return;
    
    // Find the image element within the upsell product
    const imageWrapper = upsellProduct.querySelector(".responsive-image__wrapper");
    if (!imageWrapper) return;
    
    const img = imageWrapper.querySelector("img");
    const sources = imageWrapper.querySelectorAll("source");
    
    // Get the variant image URL and create Shopify CDN URLs with proper parameters
    const variantImageSrc = variant.featured_image.src;
    const jpgUrl = this.getSizedImageUrl(variantImageSrc, 300, 'jpg');
    const webpUrl = this.getSizedImageUrl(variantImageSrc, 300, 'webp');
    
    // Update image sources
    if (img) {
      img.src = jpgUrl;
      img.dataset.src = webpUrl;
      
      // Remove srcset to prevent conflicts
      img.removeAttribute("srcset");
      img.removeAttribute("data-srcset");
    }
    
    // Update picture source elements
    sources.forEach((source) => {
      const type = source.getAttribute("type");
      if (type === "image/webp") {
        source.srcset = webpUrl;
      } else {
        source.srcset = jpgUrl;
      }
    });
  }

  /**
   * Get a sized Shopify CDN image URL with format
   */
  getSizedImageUrl(src, width, format) {
    if (!src) return '';
    
    // Remove any existing size/format parameters from the URL
    let url = src.split('?')[0];
    
    // Build the query string with Shopify CDN parameters
    const params = new URLSearchParams();
    params.set('width', width);
    if (format) {
      params.set('format', format);
    }
    
    return url + '?' + params.toString();
  }

  /**
   * Format money value
   */
  formatMoney(cents) {
    return "$" + (cents / 100).toFixed(2);
  }

  /**
   * Deselect an upsell product by handle (for multi-variant products)
   */
  deselectUpsell(productHandle, actionsEl) {
    const mainPF = document.querySelector(
      'product-form[data-accept-upsell="true"]'
    );

    // Get the stored variant ID from when the product was selected
    const variantId = actionsEl.dataset.selectedVariantId;

    // Remove the selected class and stored variant ID
    actionsEl.classList.remove("selected");
    actionsEl.classList.remove("active");
    delete actionsEl.dataset.selectedVariantId;

    // Dispatch event to notify product-form to remove this upsell
    if (mainPF && variantId) {
      mainPF.dispatchEvent(
        new CustomEvent("upsell:deselect", {
          detail: {variantId},
          bubbles: true,
        })
      );
    }
  }

  /**
   * Deselect an upsell product by variant ID (for single-variant products)
   */
  deselectUpsellByVariantId(variantId, actionsEl) {
    const mainPF = document.querySelector(
      'product-form[data-accept-upsell="true"]'
    );

    // Remove the selected class
    actionsEl.classList.remove("selected");
    actionsEl.classList.remove("active");

    // Dispatch event to notify product-form to remove this upsell
    if (mainPF) {
      mainPF.dispatchEvent(
        new CustomEvent("upsell:deselect", {
          detail: {variantId},
          bubbles: true,
        })
      );
    }
  }

  

  submitForm(form, button, overridePrice = null, overrideShipDateEnd = null) {
    if (!form) return;

    const formData = new FormData();

    const crosssellId = Number(form.querySelector('[name="variant_id"]').value);
    const crosssellQty = Number(
      form.querySelector('[name="quantity"]').value || 1
    );

    formData.append("items[0][id]", crosssellId);
    formData.append("items[0][quantity]", crosssellQty);

    // Get ship_date_end from the promise date input
    let shipDateEnd = 0;
    let promiseDate = "";

    // Line item properties
    const lineItemProps = form.querySelector("#atc-line-item-props");
    let hasOrderTypeProperty = false;
    if (lineItemProps) {
      const propertyInputs = lineItemProps.querySelectorAll(
        'input[name^="properties["]'
      );
      propertyInputs.forEach((input) => {
        const m = input.name.match(/properties\[(.*?)\]/);
        const propertyName = m && m[1] ? m[1] : null;
        if (propertyName && input.value && input.value.trim() !== "") {
          formData.append(`items[0][properties][${propertyName}]`, input.value);
          if (propertyName === "_Order Type") {
            hasOrderTypeProperty = true;
          }

          // Capture ship_date_end and promise_date for synchronization
          if (propertyName === "Shipping Time") {
            promiseDate = input.value;
            shipDateEnd = parseInt(input.dataset.shipDateEnd) || 0;
          }
        }
      });
    }

    if (window.theme?.isB2B && !hasOrderTypeProperty) {
      formData.append("items[0][properties][_Order Type]", "B2B");
    }

    // Use override ship date end if provided (from quick view)
    if (overrideShipDateEnd !== null) {
      shipDateEnd = overrideShipDateEnd;
    }

    // Tag as upsell
    formData.append(
      "items[0][properties][Bundled With]",
      this.dataset.baseProduct
    );
    formData.append(
      "items[0][properties][_grouped_id]",
      this.dataset.baseProduct
    );
    formData.append("items[0][properties][_type]", "bundle");

    // Add timestamp to upsell product (in seconds)
    const timestamp = localStorage.getItem('bundle_ts');
    formData.append("items[0][properties][_ts]", timestamp);

    // Get the upsell product price
    let upsellPrice = 0;

    if (overridePrice !== null) {
      // Use override price (from quick view variant)
      upsellPrice = overridePrice;
    } else {
      // Try to get price from the upsell card (for single-variant products)
      const upsellProduct = form.closest(".pdp-upsell__product");
      if (upsellProduct) {
        const priceSpan = upsellProduct.querySelector(
          ".pdp-upsell__product-bottom span"
        );
        if (priceSpan) {
          // Parse price from text like "+$99.00"
          const priceText = priceSpan.textContent
            .replace(/[^0-9.,]/g, "")
            .replace(",", "");
          upsellPrice = parseFloat(priceText) * 100 || 0; // Convert to cents
        }
      }

      // Fallback: try to get price from quick view modal
      if (upsellPrice === 0) {
        const qvPriceEl = document.querySelector(
          "#quick-view-content [data-qv-product-price]"
        );
        if (qvPriceEl) {
          const priceText = qvPriceEl.textContent
            .replace(/[^0-9.,]/g, "")
            .replace(",", "");
          upsellPrice = parseFloat(priceText) * 100 || 0;
        }
      }
    }

    const mainPF = document.querySelector(
      'product-form[data-accept-upsell="true"]'
    );
    if (mainPF) {
      mainPF.dispatchEvent(
        new CustomEvent("upsell:formdata", {
          detail: {
            formData,
            timestamp,
            price: upsellPrice,
            variantId: crosssellId,
            shipDateEnd: shipDateEnd,
            promiseDate: promiseDate,
          },
          bubbles: true,
        })
      );
    }

    const activeEl = this.querySelector(".pdp-upsell__actions.active");
    if (activeEl) {
      activeEl.classList.add("selected");
      activeEl.classList.remove("active");
      // Store the variant ID, price, and ship date for deselection
      activeEl.dataset.selectedVariantId = crosssellId;
      activeEl.dataset.selectedPrice = upsellPrice;
      activeEl.dataset.selectedShipDateEnd = shipDateEnd;
    }
  }
}

customElements.define("upsell-products", UpsellProducts);

document.addEventListener("DOMContentLoaded", function () {
  var sliderEl = document.getElementById("upsell-products-slider");
  if (!sliderEl) return;

  var productCount = parseInt(sliderEl.getAttribute("data-count"), 10) || 0;
  var isDesktop = window.matchMedia("(min-width: 1024px)").matches;

  if ((isDesktop && productCount > 3) || (!isDesktop && productCount > 2)) {
    var $slider = $(sliderEl);

    $slider.slick({
      slidesToShow: 3,
      slidesToScroll: 1,
      infinite: false,
      speed: 300,
      arrows: true,
      prevArrow: `<div class="pdp-upsell__arrow pdp-upsell__arrow-prev">${prevArrow}</div>`,
      nextArrow: `<div class="pdp-upsell__arrow pdp-upsell__arrow-next">${nextArrow}</div>`,
      dots: false,
      responsive: [
        {breakpoint: 1024, settings: {slidesToShow: 2, arrows: false}},
      ],
    });
  }
});
