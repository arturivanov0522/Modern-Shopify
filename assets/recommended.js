class CrossSellCartProducts extends HTMLElement {
  constructor() {
    super();
    this.selectBtns = this.querySelectorAll('[data-select-option]');
    this.addToBtns = this.querySelectorAll('[data-add-to-cart]');
    this.cart = this.closest('cart-drawer');
    this.product = null;
    this.isClicked = false;
    this.content = document.getElementById('quick-view-content');
    this.modal = document.getElementById('quick-view-modal');

    this.init();
    this.handleAccordions();
  }

  init() {
    this.selectBtns.forEach((button) => {
      button.addEventListener('click', (e) => {
        e.preventDefault();                

        const pHandle = button.getAttribute('data-product-id');
        if (pHandle) {
          fetch(`/products/${pHandle}?view=quick-view`)
            .then((res) => res.text())
            .then((html) => {              
              const newEl = document.createElement('div');
              newEl.classList.add('quick-view-content');
              newEl.innerHTML = html;              
              
              this.content.innerHTML = newEl.querySelector('#shopify-section-product-quick-view').innerHTML;
              this.modal.classList.remove('hidden');

              document.body.classList.add('overflow-hidden');
              this.initQuickViewLogic();
            });
        }
      });
    });

    this.addToBtns.forEach((button) => {
      button.addEventListener('click', () => {
        const form = button.closest('.product-item__content')?.querySelector('.recommended-product-form');
        this.submitForm(form, button);
      });
    });

    const closer = document.getElementById('close-quick-view');
    if (closer) {
      closer.addEventListener('click', () => {
        this.modal.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
      });
    }
  }

  /* -------------------------------
   * Availability UI helpers
   * ------------------------------- */

  setAddToCartState(isAvailable, form) {
    const btn = form?.querySelector('[data-quick-add-btn]');
    const msg = document.querySelector('#quick-view-unavailable-msg');
    if (!btn) return;

    if (isAvailable) {
      btn.disabled = false; // stays enabled, but you can leave this true/false as desired
      btn.setAttribute('aria-disabled', 'false');
      btn.textContent = 'Add to Cart';
      if (msg) msg.classList.add('hide');

      const bis = form.querySelector('.klaviyo-bis-trigger');
      if (bis) bis.classList.add('hide');
      btn.classList.remove('hide');
    } else {
      // Keep button enabled if you want users to click and trigger a BIS flow;
      // or leave disabled = true to block add. Here we block add explicitly.
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = 'Selection Not Available';
      if (msg) msg.classList.remove('hide');

      const bis = form.querySelector('.klaviyo-bis-trigger');
      if (bis) {
        btn.classList.add('hide');
        bis.classList.remove('hide');
      }
    }
  }

  getSelections(form) {
    // Returns array like ['Red','M', undefined]
    return [0, 1, 2].map((i) => form.querySelector(`input[name="option-${i}"]:checked`)?.value);
  }

  findMatchingVariant(product, sel) {
    return product.variants.find((v) => {
      const o1 = sel[0] == null || v.option1 == sel[0];
      const o2 = sel[1] == null || v.option2 == sel[1];
      const o3 = sel[2] == null || v.option3 == sel[2];
      return o1 && o2 && o3;
    });
  }
  
  existsAvailableVariant(product, sel) {
    const norm = (s) => (s == null || s === '' ? null : String(s).trim().replace(/\s+/g, ' '));
    const s0 = norm(sel[0]), s1 = norm(sel[1]), s2 = norm(sel[2]);

    return product.variants.some((v) => {
      if (!v.available) return false;
      const v1 = norm(v.option1), v2 = norm(v.option2), v3 = norm(v.option3);
      const o1 = s0 == null || v1 === s0;
      const o2 = s1 == null || v2 === s1;
      const o3 = s2 == null || v3 === s2;
      return o1 && o2 && o3;
    });
  }
  
  updateOptionAvailability(form, product) {
    const norm = (s) => (s == null || s === '' ? null : String(s).trim().replace(/\s+/g, ' '));
    const sel = this.getSelections(form).map(norm);

    // Helper that (re)marks ALL labels for a given option index (0|1|2)
    const markGroup = (optIdx) => {
      form.querySelectorAll(`label.variant-label[data-option="${optIdx}"]`).forEach((label) => {
        const val = norm(label.dataset.value);
        const canLead = product.variants.some((v) => {
          if (!v.available) return false;
          const vOpt = [norm(v.option1), norm(v.option2), norm(v.option3)];
          // Require this label's value on its option position,
          // and require any already-selected values on the others.
          for (let i = 0; i < 3; i++) {
            const want = (i === optIdx) ? val : sel[i];
            if (want != null && vOpt[i] !== want) return false;
          }
          return true;
        });

        label.classList.toggle('is-unavailable', !canLead);
      });
    };

    const hasColor = sel[0] != null;
    const hasSize  = sel[1] != null;
    const hasOpt3  = sel[2] != null;

    // If user picked color or size (or third), evaluate all groups explicitly
    if (hasColor || hasSize || hasOpt3) {
      markGroup(0); // colors
      markGroup(1); // sizes
      markGroup(2); // third option, if present
      return;
    }

    // Fallback: nothing selected yet → generic "can lead to an available variant" pass
    form.querySelectorAll('label.variant-label').forEach((label) => {
      const idx = Number(label.dataset.option);
      const val = norm(label.dataset.value);
      const trySel = [...sel];
      trySel[idx] = val;

      const canLead = this.existsAvailableVariant(product, trySel);
      label.classList.toggle('is-unavailable', !canLead);
    });
  }


  attachOptionChangeHandlers(form, product) {
    const variantIdInput = document.getElementById('selected-variant-id');
    const mainImage = document.querySelector('#quick-view-image img');

    const updateUIForSelection = () => {
      const sel = this.getSelections(form);
      const totalOptions = product.options?.length || 1;
      const fullPicked = sel.filter(Boolean).length === totalOptions;      

      const exact = fullPicked ? this.findMatchingVariant(product, sel) : null;

      if (fullPicked) {
       if (exact && exact.available) {
         this.setAddToCartState(true, form);
         if (variantIdInput) variantIdInput.value = exact.id;
         this.updateLineItemProperties(exact);
         this.updatePrice(exact, product);
         if (mainImage && exact?.featured_image?.src) {
           mainImage.setAttribute('src', exact.featured_image.src);
           mainImage.setAttribute('srcset', '');
         }
       } else {
         this.setAddToCartState(false, form);
         if (variantIdInput && exact) variantIdInput.value = exact.id;
         if (mainImage && exact?.featured_image?.src) {
           mainImage.setAttribute('src', exact.featured_image.src);
           mainImage.setAttribute('srcset', '');
         }
       }
     }

      // Refresh which options can lead to an available variant (just visual)
      this.updateOptionAvailability(form, product);
    };

    // Initial pass
    updateUIForSelection();

    // Bind changes
    form.querySelectorAll('input[type="radio"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        // Title “selected value” text
        radio
          .closest('.option-group')
          ?.querySelector('.option-group__title .selected-value')
          ?.replaceChildren(document.createTextNode(radio.value));

        // Visual “checked” state
        radio
          .closest('.option-group__values')
          ?.querySelectorAll('label.variant-label')
          .forEach((l) => l.classList.remove('checked'));
        radio.closest('label')?.classList.add('checked');

        updateUIForSelection();
      });
    });
  }

  /* -------------------------------
   * Price + compare price
   * ------------------------------- */

  updatePrice(variant, product) {
    const priceElement = document.querySelector('#quick-view-content [data-qv-product-price]');
    const comparePriceElement = document.querySelector('#quick-view-content [data-qv-compare-price]');
    if (!priceElement || !variant) return;

    const moneyFormat = window.theme?.moneyFormat || '${{amount}}';
    const fmt = (cents) => {
      if (typeof formatMoney === 'function') return formatMoney(cents, moneyFormat);
      const n = (Number(cents) / 100).toFixed(2);
      return moneyFormat.replace('{{amount}}', n).replace('${', '$').replace('}', '');
    };

    priceElement.textContent = fmt(variant.price);

    if (comparePriceElement) {
      if (variant.compare_at_price && variant.compare_at_price > variant.price) {
        comparePriceElement.textContent = fmt(variant.compare_at_price);
        comparePriceElement.style.display = 'inline';
      } else {
        comparePriceElement.style.display = 'none';
      }
    }
  }

  /* -------------------------------
   * Accordion behavior
   * ------------------------------- */

  handleAccordions() {
    const accordionHeadings = this.querySelectorAll('.cart-drawer__cross-sell__tab');
    const accordionContents = this.querySelectorAll('.cart-drawer__cross-sell__content');

    accordionHeadings.forEach((heading) => {
      heading.addEventListener('click', () => {
        const headingTitle = heading.getAttribute('data-title');

        heading.classList.toggle('active');

        accordionContents.forEach((content) => {
          const contentTitle = content.getAttribute('data-title');
          if (contentTitle === headingTitle) {
            content.classList.toggle('active');
          } else {
            content.classList.remove('active');
          }
        });
      });
    });
  }

  /* -------------------------------
   * Quick view boot
   * ------------------------------- */

  initQuickViewLogic() {
    const product = JSON.parse(document.querySelector('#quick-view-content #product-info').innerHTML);
    const form = document.getElementById('quick-view-form');
    if (!form) return;

    // Image cleanup (since content is injected)
    const mainImage = document.querySelector('#quick-view-image img');
    const mainImageSources = document.querySelectorAll('#quick-view-image source');
    for (const imageSource of mainImageSources) imageSource.remove();
    if (mainImage) {
      mainImage.removeAttribute('srcset');
      mainImage.removeAttribute('data-srcset');
      mainImage.removeAttribute('data-src');
    }

    // Quick add button behavior
    const quickAddBtn = form.querySelector('[data-quick-add-btn]');
    if (quickAddBtn) {
      quickAddBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.submitForm(form, quickAddBtn);
        this.modal.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
      });
    }

    // Prime UI for current variant
    const variantIdInput = document.getElementById('selected-variant-id');
    const currentVariant = product.variants.find((v) => v.id == variantIdInput?.value);
    if (currentVariant) {
      this.updateLineItemProperties(currentVariant);
      this.updatePrice(currentVariant, product);
    }

    // Drive availability visuals + gating (without disabling inputs)
    this.attachOptionChangeHandlers(form, product);
  }

  /* -------------------------------
   * Vendor notes + Promise date
   * ------------------------------- */

  updateVendorNotes(variant) {
    let variantsData = {};
    let vendor_notes_input = document.querySelector('#quick-view-content #atc-line-item-props #line-item_vendor-notes');
    let parent_line_properties = document.querySelector('#quick-view-content #atc-line-item-props');

    if (document.querySelector('#quick-view-content [data-variants-data-json]')) {
      variantsData = JSON.parse(
        document.querySelector('#quick-view-content [data-variants-data-json]').innerHTML
      );
    }

    if (!Object.keys(variantsData).length || !variant) {
      if (vendor_notes_input && parent_line_properties) {
        parent_line_properties.removeChild(vendor_notes_input);
      }
      return;
    }

    let vendor_notes = variantsData[variant.id]?.['vendor_notes'];
    if (vendor_notes != '' && vendor_notes != null) {
      if (!vendor_notes_input) {
        vendor_notes_input = document.createElement('input');
        vendor_notes_input.id = 'line-item_vendor-notes';
        vendor_notes_input.value = vendor_notes;
        vendor_notes_input.name = 'properties[_VENDOR Notes]';
        vendor_notes_input.type = 'hidden';
        if (parent_line_properties) {
          parent_line_properties.appendChild(vendor_notes_input);
        }
      }
      vendor_notes_input.setAttribute('value', vendor_notes);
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
    const promiseDateInput = document.querySelector('#quick-view-content #atc-line-item-props #line-item_promise-date');
    if (promiseDateInput && variant) {
      let promiseDate = this.calculatePromiseDate(variant);
      promiseDateInput.value = promiseDate;
    }
  }

  calculatePromiseDate(variant) {
    // Product tags (for preorder)
    let productTags = [];
    if (document.querySelector('#quick-view-content [data-product-tags-json]')) {
      productTags = JSON.parse(
        document.querySelector('#quick-view-content [data-product-tags-json]').innerHTML
      );
    }
    const isPreOrder = productTags.some((tag) => tag.toLowerCase() === 'pre-order');

    // Variant data from JSON
    let variantsData = {};
    if (document.querySelector('#quick-view-content [data-variants-data-json]')) {
      variantsData = JSON.parse(
        document.querySelector('#quick-view-content [data-variants-data-json]').innerHTML
      );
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
      shipDateText = 'Usually ships in';
    } else {
      shipDateText = 'Ships in';
    }

    let dateBeginning, dateEnding, rangeType;

    if (shipDateBegin >= 7 && shipDateEnd >= 14) {
      dateBeginning = Math.floor(shipDateBegin / 7);
      dateEnding = Math.floor(shipDateEnd / 7);
      if (dateBeginning === dateEnding) singleShipValue = true;
      rangeType = 'weeks';
    } else {
      dateBeginning = shipDateBegin;
      dateEnding = shipDateEnd;
      if (dateBeginning === dateEnding) singleShipValue = true;
      rangeType = 'business days';
      if (dateEnding === 1) rangeType = 'business day';
    }

    let processedBackorderDate = backorderDate;
    if (backorderDate === '-') {
      if (!stockNotes) {
        processedBackorderDate = false;
        shipDateText = 'Ships in';
      }
    } else if (backorderDate && backorderDate.length > 6) {
      if (backorderDate.includes('-')) {
        processedBackorderDate = backorderDate.replace(/-/g, '/');
      }
      const checkDates = processedBackorderDate.split('/');
      if (checkDates[0].length > 2) {
        const date = new Date(processedBackorderDate);
        processedBackorderDate =
          (date.getMonth() + 1).toString().padStart(2, '0') +
          '/' +
          date.getDate().toString().padStart(2, '0') +
          '/' +
          date.getFullYear();
      }
    } else if (backorderDate && backorderDate.length <= 6) {
      processedBackorderDate = false;
    }

    const warehouseNyCheck = warehouseData.in_stock_newyork === 'true';
    const warehouseFlCheck = warehouseData.in_stock_florida === 'true';
    const warehouseUtCheck = warehouseData.in_stock_utah === 'true';

    if (warehouseNyCheck) {
      warehouseNewyork = true;
      warehouseStock = true;
      dateBeginning = 5;
      dateEnding = 7;
      rangeType = 'business days';
      shipDateText = 'Ships in ';
      singleShipValue = false;
    }

    if (!warehouseNewyork) {
      if (warehouseFlCheck) {
        warehouseFlorida = true;
        warehouseStock = true;
        dateBeginning = 5;
        dateEnding = 7;
        rangeType = 'business days';
        shipDateText = 'Ships in ';
        singleShipValue = false;
      }

      if (warehouseUtCheck) {
        warehouseUtah = true;
        warehouseStock = true;
        dateBeginning = 5;
        dateEnding = 7;
        rangeType = 'business days';
        shipDateText = 'Ships in ';
        singleShipValue = false;
      }
    }

    let promiseDate = '';

    if (!warehouseStock) {
      if (processedBackorderDate) {
        promiseDate += (isPreOrder ? 'Pre-Order' : 'Backordered') + '. Scheduled to ship by ' + processedBackorderDate + '.';
      } else if (stockNotes) {
        promiseDate += stockNotes;
      }
    }

    if (warehouseStock) {
      promiseDate += 'In Stock. ';
    }

    if (!shipDateText.includes('Usually')) {
      promiseDate += shipDateText + ' ';
      if (!singleShipValue) {
        promiseDate += dateBeginning + '-';
      }
      promiseDate += dateEnding + ' ' + rangeType + '.';
    }

    if (!promiseDate.trim()) {
      if (variant.available) {
        promiseDate = 'In Stock. Usually ships within 1-2 business days.';
      } else {
        promiseDate = 'Out of Stock. Please check back later.';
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

  /* -------------------------------
   * Add to cart submission
   * ------------------------------- */

  submitForm(form, button) {
    if (!form) return;
    const config = fetchConfig('javascript');
    config.headers['X-Requested-With'] = 'XMLHttpRequest';
    delete config.headers['Content-Type'];

    const formData = new FormData();

    const crosssellId = Number(form.querySelector('[name="id"]').value);
    const crosssellQty = Number(form.querySelector('[name="quantity"]').value || 1);

    formData.append('items[0][id]', crosssellId);
    formData.append('items[0][quantity]', crosssellQty);

    // Line item properties
    const lineItemProps = form.querySelector('#atc-line-item-props');
    if (lineItemProps) {
      const propertyInputs = lineItemProps.querySelectorAll('input[name^="properties["]');
      propertyInputs.forEach((input) => {
        const m = input.name.match(/properties\[(.*?)\]/);
        const propertyName = m && m[1] ? m[1] : null;
        if (propertyName && input.value && input.value.trim() !== '') {
          formData.append(`items[0][properties][${propertyName}]`, input.value);
        }
      });
    }

    // Tag as upsell
    formData.append('items[0][properties][_type]', 'crosssell');    

    if (this.cart) {
      formData.append(
        'sections',
        this.cart.getSectionsToRender().map((section) => section.id)
      );
      formData.append('sections_url', window.location.pathname);
      this.cart.setActiveElement(document.activeElement);
    }

    button && (button.innerHTML = 'Adding to cart');
    const isCartDrawer = button?.getAttribute('data-is-cart');

    config.body = formData;
    fetch(`${routes.cart_add_url}`, config)
      .then((response) => response.json())
      .then((response) => {
        if (response.status) {
          publish(PUB_SUB_EVENTS.cartError, {
            source: 'product-form',
            productVariantId: formData.get('id'),
            errors: response.errors || response.description,
            message: response.message
          });
          console.log('error = ', response.description);
          return;
        }
        this.cart?.renderContents(response);
      })
      .catch((e) => {
        if (button) button.innerHTML = 'Add to cart';
        console.error(e);
        if (isCartDrawer != '1') document.body.classList.remove('overflow-hidden');
      })
      .finally(() => {
        if (button) button.innerHTML = 'Add to cart';
        if (this.cart && this.cart.classList.contains('is-empty')) this.cart.classList.remove('is-empty');
        if (isCartDrawer != '1') document.body.classList.remove('overflow-hidden');
        this.handleAccordions();
      });
  }
}

customElements.define('cross-sell-cart-products', CrossSellCartProducts);

class CrossSellProduct extends HTMLElement {
  constructor() {
    super();
    this.modal = document.getElementById('quick-view-modal');
    this.content = document.getElementById('quick-view-content');
    this.selectBtns = this.querySelectorAll('[data-select-option]');
    this.addToBtns = this.querySelectorAll('[data-add-to-cart]');
    this.cart = document.querySelector('cart-drawer');
    this.tabHeadings = this.querySelectorAll('.product-tab__heading');
    this.tabContents = this.querySelectorAll('.product-tab__content');

    this.product = null;
    this.init();
  }

  init() {
    this.slickInit();

    this.selectBtns.forEach((button) => {
      button.addEventListener('click', (e) => {
        e.preventDefault();

        const pHandle = button.getAttribute('data-product-id');
        if (pHandle) {
          fetch(`/products/${pHandle}?view=quick-view`)
            .then((res) => res.text())
            .then((html) => {
              const newEl = document.createElement('div');
              newEl.classList.add('quick-view-content');
              newEl.innerHTML = html;              

              this.content.innerHTML = newEl.querySelector('#shopify-section-product-quick-view').innerHTML;
              this.modal.classList.remove('hidden');

              document.body.classList.add('overflow-hidden');
              this.initQuickViewLogic();
            });
        }
      });
    });

    this.addToBtns.forEach((button) => {
      button.addEventListener('click', () => {
        const form = button.closest('.product-item__content')?.querySelector('.recommended-product-form');
        this.submitForm(form, button);
      });
    });

    const closeBtn = document.getElementById('close-quick-view');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        this.modal.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
      });
    }

    const overlay = document.querySelector('.modal-content__overlay');
    if (overlay) {
      overlay.addEventListener('click', () => {
        this.modal.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
      });
    }

    this.tabHeadings.forEach((heading) => {
      heading.addEventListener('click', (e) => {
        e.preventDefault();
        const title = heading.getAttribute('data-title');

        this.tabHeadings.forEach((rmItem) => rmItem.classList.remove('active'));
        heading.classList.add('active');

        this.tabContents.forEach((content) => {
          const content_title = content.getAttribute('data-title');
          if (content_title === title) {
            content.classList.remove('hidden');
          } else {
            content.classList.add('hidden');
          }
        });
      });
    });
  }

  /* -------------------------------
   * Availability UI helpers (new)
   * ------------------------------- */

  setAddToCartState(isAvailable, form) {
    const btn = form?.querySelector('[data-quick-add-btn]');
    const msg = document.querySelector('#quick-view-unavailable-msg');
    if (!btn) return;

    if (isAvailable) {
      btn.disabled = false;
      btn.setAttribute('aria-disabled', 'false');
      btn.textContent = 'Add to Cart';
      if (msg) msg.classList.add('hide');
      const bis = form.querySelector('.klaviyo-bis-trigger');
      if (bis) bis.classList.add('hide');
      btn.classList.remove('hide');
    } else {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.textContent = 'Selection Not Available';
      if (msg) msg.classList.remove('hide');
      const bis = form.querySelector('.klaviyo-bis-trigger');
      if (bis) {
        btn.classList.add('hide');
        bis.classList.remove('hide');
      }
    }
  }

  // Ensure each label knows which option index/value it represents
  ensureOptionDatasets(form) {
    const groups = [...form.querySelectorAll('.option-group')];
    groups.forEach((group, i) => {
      const labels = group.querySelectorAll('label.variant-label');
      labels.forEach((label) => {
        const input = label.querySelector('input[type="radio"]');
        if (!input) return;
        if (!label.dataset.option) {
          const m = (input.name || '').match(/option-(\d+)/);
          label.dataset.option = m ? m[1] : String(i);
        }
        if (!label.dataset.value) {
          label.dataset.value = input.value;
        }
      });
    });
  }

  getSelections(form) {
    // Returns array like ['Red','M', undefined]
    const names = [...new Set([...form.querySelectorAll('input[type="radio"][name^="option-"]')].map((i) => i.name))];
    return names
      .sort((a, b) => parseInt(a.split('-')[1]) - parseInt(b.split('-')[1]))
      .map((name) => form.querySelector(`input[type="radio"][name="${name}"]:checked`)?.value);
  }

  findMatchingVariant(product, sel) {
    return product.variants.find((v) => {
      const o1 = sel[0] == null || v.option1 == sel[0];
      const o2 = sel[1] == null || v.option2 == sel[1];
      const o3 = sel[2] == null || v.option3 == sel[2];
      return o1 && o2 && o3;
    });
  }

  existsAvailableVariant(product, sel) {
    const norm = (s) => (s == null || s === '' ? null : String(s).trim().replace(/\s+/g, ' '));
    const s0 = norm(sel[0]), s1 = norm(sel[1]), s2 = norm(sel[2]);

    return product.variants.some((v) => {
      if (!v.available) return false;
      const v1 = norm(v.option1), v2 = norm(v.option2), v3 = norm(v.option3);
      const o1 = s0 == null || v1 === s0;
      const o2 = s1 == null || v2 === s1;
      const o3 = s2 == null || v3 === s2;
      return o1 && o2 && o3;
    });
  }

  updateOptionAvailability(form, product) {
    const norm = (s) => (s == null || s === '' ? null : String(s).trim().replace(/\s+/g, ' '));
    const sel = this.getSelections(form).map(norm);

    // Helper that (re)marks ALL labels for a given option index (0|1|2)
    const markGroup = (optIdx) => {
      form.querySelectorAll(`label.variant-label[data-option="${optIdx}"]`).forEach((label) => {
        const val = norm(label.dataset.value);
        const canLead = product.variants.some((v) => {
          if (!v.available) return false;
          const vOpt = [norm(v.option1), norm(v.option2), norm(v.option3)];
          // Require this label's value on its option position,
          // and require any already-selected values on the others.
          for (let i = 0; i < 3; i++) {
            const want = (i === optIdx) ? val : sel[i];
            if (want != null && vOpt[i] !== want) return false;
          }
          return true;
        });

        label.classList.toggle('is-unavailable', !canLead);
      });
    };

    const hasColor = sel[0] != null;
    const hasSize  = sel[1] != null;
    const hasOpt3  = sel[2] != null;

    // If user picked color or size (or third), evaluate all groups explicitly
    if (hasColor || hasSize || hasOpt3) {
      markGroup(0); // colors
      markGroup(1); // sizes
      markGroup(2); // third option, if present
      return;
    }

    // Fallback: nothing selected yet → generic "can lead to an available variant" pass
    form.querySelectorAll('label.variant-label').forEach((label) => {
      const idx = Number(label.dataset.option);
      const val = norm(label.dataset.value);
      const trySel = [...sel];
      trySel[idx] = val;

      const canLead = this.existsAvailableVariant(product, trySel);
      label.classList.toggle('is-unavailable', !canLead);
    });
  }

  attachOptionChangeHandlers(form, product) {
    const variantIdInput = document.getElementById('selected-variant-id');
    const mainImage = document.querySelector('#quick-view-image img');

    const updateUIForSelection = () => {
      const sel = this.getSelections(form);
      const totalOptions = product.options?.length || sel.length || 1;
      const fullPicked = sel.filter(Boolean).length === totalOptions;

      const exact = fullPicked ? this.findMatchingVariant(product, sel) : null;

      if (fullPicked) {
       if (exact && exact.available) {
         this.setAddToCartState(true, form);
         if (variantIdInput) variantIdInput.value = exact.id;
         this.updateLineItemProperties(exact);
         this.updatePrice(exact, product);
         if (mainImage && exact?.featured_image?.src) {
           mainImage.setAttribute('src', exact.featured_image.src);
           mainImage.setAttribute('srcset', '');
         }
       } else {
         this.setAddToCartState(false, form);
         if (variantIdInput && exact) variantIdInput.value = exact.id;
         if (mainImage && exact?.featured_image?.src) {
           mainImage.setAttribute('src', exact.featured_image.src);
           mainImage.setAttribute('srcset', '');
         }
       }
     }

      this.updateOptionAvailability(form, product);
    };

    // Initial pass
    updateUIForSelection();

    // Bind change events and keep title/checked styling in sync
    form.querySelectorAll('input[type="radio"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        radio
          .closest('.option-group')
          ?.querySelector('.option-group__title .selected-value')
          ?.replaceChildren(document.createTextNode(radio.value));

        radio
          .closest('.option-group__values')
          ?.querySelectorAll('label.variant-label')
          .forEach((l) => l.classList.remove('checked'));
        radio.closest('label')?.classList.add('checked');

        updateUIForSelection();
      });
    });
  }

  /* -------------------------------
   * Quick view boot
   * ------------------------------- */

  initQuickViewLogic() {
    const product = JSON.parse(document.querySelector('#quick-view-content #product-info').innerHTML);
    const form = document.getElementById('quick-view-form');
    if (!form) return;

    // Optional: keep a reference if needed elsewhere
    this.product = product;

    // Image cleanup (since content is injected)
    const mainImage = document.querySelector('#quick-view-image img');
    const mainImageSources = document.querySelectorAll('#quick-view-image source');
    for (const imageSource of mainImageSources) imageSource.remove();
    if (mainImage) {
      mainImage.removeAttribute('srcset');
      mainImage.removeAttribute('data-srcset');
      mainImage.removeAttribute('data-src');
    }

    // Quick add button behavior
    const quickAddBtn = form.querySelector('[data-quick-add-btn]');
    if (quickAddBtn) {
      quickAddBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.submitForm(form, quickAddBtn);
        this.modal.classList.add('hidden');
        document.body.classList.remove('overflow-hidden');
      });
    }

    // Prime UI for current variant
    const variantIdInput = document.getElementById('selected-variant-id');
    const currentVariant = product.variants.find((v) => v.id == variantIdInput?.value);
    if (currentVariant) {
      this.updateLineItemProperties(currentVariant);
      this.updatePrice(currentVariant, product);
    }

    // New: drive availability visuals + gating (no disabling inputs)
    this.attachOptionChangeHandlers(form, product);
  }

  /* -------------------------------
   * Vendor notes + Promise date
   * ------------------------------- */

  updateVendorNotes(variant) {
    let variantsData = {};
    let vendor_notes_input = document.querySelector('#quick-view-content #atc-line-item-props #line-item_vendor-notes');
    let parent_line_properties = document.querySelector('#quick-view-content #atc-line-item-props');

    if (document.querySelector('#quick-view-content [data-variants-data-json]')) {
      variantsData = JSON.parse(
        document.querySelector('#quick-view-content [data-variants-data-json]').innerHTML
      );
    }

    if (!Object.keys(variantsData).length || !variant) {
      if (vendor_notes_input && parent_line_properties) {
        parent_line_properties.removeChild(vendor_notes_input);
      }
      return;
    }

    let vendor_notes = variantsData[variant.id]?.['vendor_notes'];
    if (vendor_notes != '' && vendor_notes != null) {
      if (!vendor_notes_input) {
        vendor_notes_input = document.createElement('input');
        vendor_notes_input.id = 'line-item_vendor-notes';
        vendor_notes_input.value = vendor_notes;
        vendor_notes_input.name = 'properties[_VENDOR Notes]';
        vendor_notes_input.type = 'hidden';
        if (parent_line_properties) {
          parent_line_properties.appendChild(vendor_notes_input);
        }
      }
      vendor_notes_input.setAttribute('value', vendor_notes);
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
    const promiseDateInput = document.querySelector('#quick-view-content #atc-line-item-props #line-item_promise-date');
    if (promiseDateInput && variant) {
      let promiseDate = this.calculatePromiseDate(variant);
      promiseDateInput.value = promiseDate;
    }
  }

  calculatePromiseDate(variant) {
    // Product tags (for preorder)
    let productTags = [];
    if (document.querySelector('#quick-view-content [data-product-tags-json]')) {
      productTags = JSON.parse(
        document.querySelector('#quick-view-content [data-product-tags-json]').innerHTML
      );
    }
    const isPreOrder = productTags.some((tag) => tag.toLowerCase() === 'pre-order');

    // Variant data from JSON
    let variantsData = {};
    if (document.querySelector('#quick-view-content [data-variants-data-json]')) {
      variantsData = JSON.parse(
        document.querySelector('#quick-view-content [data-variants-data-json]').innerHTML
      );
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
      shipDateText = 'Usually ships in';
    } else {
      shipDateText = 'Ships in';
    }

    let dateBeginning, dateEnding, rangeType;

    if (shipDateBegin >= 7 && shipDateEnd >= 14) {
      dateBeginning = Math.floor(shipDateBegin / 7);
      dateEnding = Math.floor(shipDateEnd / 7);
      if (dateBeginning === dateEnding) singleShipValue = true;
      rangeType = 'weeks';
    } else {
      dateBeginning = shipDateBegin;
      dateEnding = shipDateEnd;
      if (dateBeginning === dateEnding) singleShipValue = true;
      rangeType = 'business days';
      if (dateEnding === 1) rangeType = 'business day';
    }

    let processedBackorderDate = backorderDate;
    if (backorderDate === '-') {
      if (!stockNotes) {
        processedBackorderDate = false;
        shipDateText = 'Ships in';
      }
    } else if (backorderDate && backorderDate.length > 6) {
      if (backorderDate.includes('-')) {
        processedBackorderDate = backorderDate.replace(/-/g, '/');
      }
      const checkDates = processedBackorderDate.split('/');
      if (checkDates[0].length > 2) {
        const date = new Date(processedBackorderDate);
        processedBackorderDate =
          (date.getMonth() + 1).toString().padStart(2, '0') +
          '/' +
          date.getDate().toString().padStart(2, '0') +
          '/' +
          date.getFullYear();
      }
    } else if (backorderDate && backorderDate.length <= 6) {
      processedBackorderDate = false;
    }

    const warehouseNyCheck = warehouseData.in_stock_newyork === 'true';
    const warehouseFlCheck = warehouseData.in_stock_florida === 'true';
    const warehouseUtCheck = warehouseData.in_stock_utah === 'true';

    if (warehouseNyCheck) {
      warehouseNewyork = true;
      warehouseStock = true;
      dateBeginning = 5;
      dateEnding = 7;
      rangeType = 'business days';
      shipDateText = 'Ships in ';
      singleShipValue = false;
    }

    if (!warehouseNewyork) {
      if (warehouseFlCheck) {
        warehouseFlorida = true;
        warehouseStock = true;
        dateBeginning = 5;
        dateEnding = 7;
        rangeType = 'business days';
        shipDateText = 'Ships in ';
        singleShipValue = false;
      }

      if (warehouseUtCheck) {
        warehouseUtah = true;
        warehouseStock = true;
        dateBeginning = 5;
        dateEnding = 7;
        rangeType = 'business days';
        shipDateText = 'Ships in ';
        singleShipValue = false;
      }
    }

    let promiseDate = '';

    if (!warehouseStock) {
      if (processedBackorderDate) {
        promiseDate += (isPreOrder ? 'Pre-Order' : 'Backordered') + '. Scheduled to ship by ' + processedBackorderDate + '.';
      } else if (stockNotes) {
        promiseDate += stockNotes;
      }
    }

    if (warehouseStock) {
      promiseDate += 'In Stock. ';
    }

    if (!shipDateText.includes('Usually')) {
      promiseDate += shipDateText + ' ';
      if (!singleShipValue) {
        promiseDate += dateBeginning + '-';
      }
      promiseDate += dateEnding + ' ' + rangeType + '.';
    }

    if (!promiseDate.trim()) {
      if (variant.available) {
        promiseDate = 'In Stock. Usually ships within 1-2 business days.';
      } else {
        promiseDate = 'Out of Stock. Please check back later.';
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

  /* -------------------------------
   * Price + compare price
   * ------------------------------- */

  updatePrice(variant, product) {
    const priceElement = document.querySelector('#quick-view-content [data-qv-product-price]');
    const comparePriceElement = document.querySelector('#quick-view-content [data-qv-compare-price]');
    if (!priceElement || !variant) return;

    const moneyFormat = window.theme?.moneyFormat || '${{amount}}';
    const fmt = (cents) => {
      if (typeof formatMoney === 'function') return formatMoney(cents, moneyFormat);
      const n = (Number(cents) / 100).toFixed(2);
      return moneyFormat.replace('{{amount}}', n).replace('${', '$').replace('}', '');
    };

    priceElement.textContent = fmt(variant.price);

    if (comparePriceElement) {
      if (variant.compare_at_price && variant.compare_at_price > variant.price) {
        comparePriceElement.textContent = fmt(variant.compare_at_price);
        comparePriceElement.style.display = 'inline';
      } else {
        comparePriceElement.style.display = 'none';
      }
    }
  }

  /* -------------------------------
   * Add to cart submission
   * ------------------------------- */

  submitForm(form, button) {
    if (!form) return;
    const config = fetchConfig('javascript');
    config.headers['X-Requested-With'] = 'XMLHttpRequest';
    delete config.headers['Content-Type'];

    const formData = new FormData();

    const crosssellId = Number(form.querySelector('[name="id"]').value);
    const crosssellQty = Number(form.querySelector('[name="quantity"]').value || 1);

    formData.append('items[0][id]', crosssellId);
    formData.append('items[0][quantity]', crosssellQty);

    // Line item properties
    const lineItemProps = form.querySelector('#atc-line-item-props');
    if (lineItemProps) {
      const propertyInputs = lineItemProps.querySelectorAll('input[name^="properties["]');
      propertyInputs.forEach((input) => {
        const m = input.name.match(/properties\[(.*?)\]/);
        const propertyName = m && m[1] ? m[1] : null;
        if (propertyName && input.value && input.value.trim() !== '') {
          formData.append(`items[0][properties][${propertyName}]`, input.value);
        }
      });
    }

    // Tag as upsell
    formData.append('items[0][properties][_type]', 'crosssell');    

    if (this.cart) {
      formData.append(
        'sections',
        this.cart.getSectionsToRender().map((section) => section.id)
      );
      formData.append('sections_url', window.location.pathname);
      this.cart.setActiveElement(document.activeElement);
    }

    button && (button.innerHTML = 'Adding to cart');
    const isCartDrawer = button?.getAttribute('data-is-cart');

    config.body = formData;
    fetch(`${routes.cart_add_url}`, config)
      .then((response) => response.json())
      .then((response) => {
        if (response.status) {
          publish(PUB_SUB_EVENTS.cartError, {
            source: 'product-form',
            productVariantId: formData.get('id'),
            errors: response.errors || response.description,
            message: response.message
          });
          console.log('error = ', response.description);
          return;
        }
        this.cart?.renderContents(response);
      })
      .catch((e) => {
        if (button) button.innerHTML = 'Add to cart';
        console.error(e);
        if (isCartDrawer != '1') document.body.classList.remove('overflow-hidden');
      })
      .finally(() => {
        if (button) button.innerHTML = 'Add to cart';
        if (this.cart && this.cart.classList.contains('is-empty')) this.cart.classList.remove('is-empty');
        if (isCartDrawer != '1') document.body.classList.remove('overflow-hidden');
      });
  }

  /* -------------------------------
   * Sliders
   * ------------------------------- */

  slickInit() {
    const sliders = document.querySelectorAll('#swiper-list');
    sliders.forEach((slider) => {
      $(slider).slick({
        slidesToShow: 4,
        slidesToScroll: 1,
        infinite: false,
        arrows: true,
        prevArrow: '<button type="button" class="slick-prev swiper-button-prev">Previous</button>',
        nextArrow: '<button type="button" class="slick-next swiper-button-next">Next</button>',
        responsive: [
          { breakpoint: 1024, settings: { slidesToShow: 3, slidesToScroll: 1 } },
          { breakpoint: 768, settings: { slidesToShow: 2, slidesToScroll: 1 } },
          { breakpoint: 480, settings: { slidesToShow: 1, slidesToScroll: 1 } }
        ]
      });
    });

    const groupSliders = document.querySelectorAll('#swiper-group-list');
    groupSliders.forEach((slider) => {
      $(slider).slick({
        slidesToShow: 2.7,
        slidesToScroll: 1,
        infinite: false,
        arrows: true,
        prevArrow: '<button type="button" class="slick-prev swiper-button-prev">Previous</button>',
        nextArrow: '<button type="button" class="slick-next swiper-button-next">Next</button>',
        responsive: [
          { breakpoint: 1024, settings: { slidesToShow: 2.5, slidesToScroll: 1 } },
          { breakpoint: 768, settings: { slidesToShow: 2, slidesToScroll: 1 } },
          { breakpoint: 480, settings: { slidesToShow: 1.5, slidesToScroll: 1 } }
        ]
      });
    });
  }
}

customElements.define('cross-sell-product', CrossSellProduct);