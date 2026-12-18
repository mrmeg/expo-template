package com.margelo.nitro.app.host

import android.graphics.Typeface
import android.os.Build
import android.text.InputType
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import java.util.WeakHashMap

/** Applies [TextInputOptions] to NitroUI's EditText. The input type is rebuilt from the settings kept here. */
internal object TextInputConfigurator {
  private class InputState(val multiline: Boolean) {
    var secure = false
    var keyboardType = KeyboardType.DEFAULT
    var autoCapitalize: AutoCapitalize? = null
    var autoCorrect: Boolean? = null
    var placeholderColor: Int? = null
  }

  private val states = WeakHashMap<EditText, InputState>()

  private fun state(editor: EditText) = states.getOrPut(editor) {
    InputState(editor.inputType and InputType.TYPE_TEXT_FLAG_MULTI_LINE != 0)
  }

  fun apply(options: TextInputOptions, editor: EditText) {
    val state = state(editor)
    var inputTypeChanged = false
    options.secureTextEntry?.let { state.secure = it; inputTypeChanged = true }
    options.keyboardType?.let { state.keyboardType = it; inputTypeChanged = true }
    options.autoCapitalize?.let { state.autoCapitalize = it; inputTypeChanged = true }
    options.autoCorrect?.let { state.autoCorrect = it; inputTypeChanged = true }
    if (inputTypeChanged) {
      // A password input type switches TextView to a monospace typeface. Keep the input's font.
      val typeface = editor.typeface
      val selectionStart = editor.selectionStart
      val selectionEnd = editor.selectionEnd
      editor.inputType = inputType(state)
      editor.typeface = typeface
      if (selectionStart >= 0 && selectionEnd >= 0 && selectionEnd <= editor.text.length) {
        editor.setSelection(selectionStart, selectionEnd)
      }
    }
    var imeChanged = inputTypeChanged
    options.returnKeyType?.let {
      editor.imeOptions = (editor.imeOptions and EditorInfo.IME_MASK_ACTION.inv()) or imeAction(it)
      imeChanged = true
    }
    options.autoComplete?.let { applyAutoComplete(editor, it) }
    options.color?.let { editor.setTextColor(HostColor.argb(it)) }
    options.placeholderColor?.let {
      val color = HostColor.argb(it)
      state.placeholderColor = color
      editor.setHintTextColor(color)
    }
    options.selectionColor?.let { applySelectionColor(editor, HostColor.argb(it)) }
    options.textAlign?.let { applyTextAlign(editor, it) }
    options.editable?.let {
      // The EditText has no children, so disabling it only stops editing it.
      editor.isEnabled = it
      if (!it) editor.clearFocus()
    }
    if (imeChanged && editor.hasFocus()) {
      val keyboard = editor.context.getSystemService(InputMethodManager::class.java)
      keyboard.restartInput(editor)
    }
  }

  fun setFont(editor: EditText, typeface: Typeface?, textSizePixels: Float) {
    editor.typeface = typeface
    editor.setTextSize(TypedValue.COMPLEX_UNIT_PX, textSizePixels)
  }

  fun setOnSubmitEditing(editor: EditText, callback: Callback<(text: String) -> Unit>?) {
    if (callback == null) {
      editor.setOnEditorActionListener(null)
      submitHandlers.remove(editor)
      return
    }
    submitHandlers[editor] = true
    editor.setOnEditorActionListener { view, actionId, event ->
      // A hardware or IME enter key arrives as a key event; react once, on its down event.
      val isEnterKey = event != null && event.keyCode == KeyEvent.KEYCODE_ENTER
      if (isEnterKey && event.action != KeyEvent.ACTION_DOWN) return@setOnEditorActionListener true
      if (!isEnterKey && actionId == EditorInfo.IME_NULL) return@setOnEditorActionListener false
      callback.callAndForget(view.text.toString())
      // Returning false lets the IME action run: done closes the keyboard, next moves focus.
      false
    }
  }

  private val submitHandlers = WeakHashMap<EditText, Boolean>()

  fun hasSubmitHandler(editor: EditText) = submitHandlers[editor] == true

  fun placeholderColor(editor: EditText) = states[editor]?.placeholderColor

  private fun inputType(state: InputState): Int {
    val multiline = if (state.multiline) InputType.TYPE_TEXT_FLAG_MULTI_LINE else 0
    val numeric = when (state.keyboardType) {
      KeyboardType.NUMERIC -> InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_SIGNED or InputType.TYPE_NUMBER_FLAG_DECIMAL
      KeyboardType.NUMBER_PAD -> InputType.TYPE_CLASS_NUMBER
      KeyboardType.DECIMAL_PAD -> InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL
      else -> null
    }
    if (numeric != null) {
      return if (state.secure) numeric or InputType.TYPE_NUMBER_VARIATION_PASSWORD else numeric
    }
    if (state.keyboardType == KeyboardType.PHONE_PAD) return InputType.TYPE_CLASS_PHONE
    var type = InputType.TYPE_CLASS_TEXT or multiline
    type = type or when {
      state.secure -> InputType.TYPE_TEXT_VARIATION_PASSWORD
      state.keyboardType == KeyboardType.EMAIL_ADDRESS -> InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
      state.keyboardType == KeyboardType.URL -> InputType.TYPE_TEXT_VARIATION_URI
      else -> InputType.TYPE_TEXT_VARIATION_NORMAL
    }
    type = type or when (state.autoCapitalize) {
      AutoCapitalize.CHARACTERS -> InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS
      AutoCapitalize.WORDS -> InputType.TYPE_TEXT_FLAG_CAP_WORDS
      AutoCapitalize.SENTENCES -> InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
      AutoCapitalize.NONE, null -> 0
    }
    type = type or when (state.autoCorrect) {
      true -> InputType.TYPE_TEXT_FLAG_AUTO_CORRECT
      false -> InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
      null -> 0
    }
    return type
  }

  private fun imeAction(type: ReturnKeyType): Int = when (type) {
    ReturnKeyType.DEFAULT -> EditorInfo.IME_ACTION_UNSPECIFIED
    ReturnKeyType.DONE -> EditorInfo.IME_ACTION_DONE
    ReturnKeyType.GO -> EditorInfo.IME_ACTION_GO
    ReturnKeyType.NEXT -> EditorInfo.IME_ACTION_NEXT
    ReturnKeyType.SEARCH -> EditorInfo.IME_ACTION_SEARCH
    ReturnKeyType.SEND -> EditorInfo.IME_ACTION_SEND
  }

  private fun applyAutoComplete(editor: EditText, type: AutoComplete) {
    if (type == AutoComplete.OFF) {
      editor.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
      editor.setAutofillHints(null)
      return
    }
    editor.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_YES
    val hint = when (type) {
      AutoComplete.EMAIL -> View.AUTOFILL_HINT_EMAIL_ADDRESS
      AutoComplete.USERNAME -> View.AUTOFILL_HINT_USERNAME
      AutoComplete.PASSWORD -> View.AUTOFILL_HINT_PASSWORD
      AutoComplete.NEW_PASSWORD -> "newPassword"
      AutoComplete.ONE_TIME_CODE -> "smsOTPCode"
      AutoComplete.NAME -> View.AUTOFILL_HINT_NAME
      AutoComplete.GIVEN_NAME -> "personGivenName"
      AutoComplete.FAMILY_NAME -> "personFamilyName"
      AutoComplete.TEL -> View.AUTOFILL_HINT_PHONE
      AutoComplete.STREET_ADDRESS -> "streetAddress"
      AutoComplete.POSTAL_CODE -> View.AUTOFILL_HINT_POSTAL_CODE
      AutoComplete.URL -> "url"
      AutoComplete.OFF -> return
    }
    editor.setAutofillHints(hint)
  }

  private fun applySelectionColor(editor: EditText, color: Int) {
    // The selection highlight is drawn translucent, as the platform does with its accent color.
    editor.highlightColor = (color and 0x00ffffff) or (0x66 shl 24)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      editor.textCursorDrawable?.mutate()?.setTint(color)
      editor.textSelectHandle?.mutate()?.setTint(color)
      editor.textSelectHandleLeft?.mutate()?.setTint(color)
      editor.textSelectHandleRight?.mutate()?.setTint(color)
    }
  }

  private fun applyTextAlign(editor: EditText, align: TextAlign) {
    val vertical = editor.gravity and Gravity.VERTICAL_GRAVITY_MASK
    val horizontal = when (align) {
      TextAlign.NATURAL, TextAlign.LEFT -> Gravity.START
      TextAlign.CENTER -> Gravity.CENTER_HORIZONTAL
      TextAlign.RIGHT -> Gravity.END
    }
    editor.gravity = vertical or horizontal
    editor.textAlignment = when (align) {
      TextAlign.NATURAL -> View.TEXT_ALIGNMENT_GRAVITY
      TextAlign.LEFT -> View.TEXT_ALIGNMENT_VIEW_START
      TextAlign.CENTER -> View.TEXT_ALIGNMENT_CENTER
      TextAlign.RIGHT -> View.TEXT_ALIGNMENT_VIEW_END
    }
  }
}
