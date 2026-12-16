//! The review set file that `npm run review:set` writes and `review load`
//! reads (`docs/specs/review-portal.md` section 3).
//!
//! The checks are the rules of `content/schema/review/v1/review-set.json` and
//! of section 3.6. The image has no schema files, so they are code here. A test
//! keeps the two the same (section 11.3).

use std::collections::{HashMap, HashSet};

use serde_json::{Map, Value};
use unicode_normalization::is_nfc;

use crate::review::reviewers::RoleId;
use crate::review::text::{compare_form, is_refused, is_valid_answer};

/// Most bytes of a set file (section 3.6, rule 5).
pub const MAX_BYTES: usize = 4 * 1024 * 1024;

/// Most characters of a short text, of a text and of a choice.
const SHORT_TEXT: usize = 300;
const TEXT: usize = 2000;

/// The most positions that the listening order must keep between the two clips
/// of a repeat pair (ADR-0019 section 2, rule 1).
const REPEAT_MIN_GAP: usize = 15;

/// The categories that v1 loads: rule P2 without `audio` and `vulgar`.
const CATEGORIES: [&str; 11] = [
    "romanization",
    "main-spelling",
    "script",
    "meaning",
    "register",
    "alt-word",
    "phrase",
    "confirm-list",
    "kin",
    "forms",
    "open-question",
];
/// The categories of a row with no choices.
const FREE_CATEGORIES: [&str; 2] = ["alt-word", "open-question"];
/// The register values of ADR-0008 without `vulgar`.
const REGISTERS: [&str; 6] = [
    "colloquial",
    "neutral",
    "formal",
    "literary",
    "old-fashioned",
    "slang",
];

/// A set file that passed every check.
#[derive(Debug)]
pub struct ReviewSet {
    pub language: String,
    /// The batch file name without `.md`.
    pub batch: String,
    pub batch_number: String,
    /// The `**Reviewer:**` line of the batch file.
    pub reviewer: RoleId,
    pub source_path: String,
    pub source_sha256: String,
    pub source_commit: String,
    pub title: String,
    /// Blocks.
    pub intro: Value,
    pub items: Vec<Item>,
}

/// One open row of the batch file.
#[derive(Debug)]
pub struct Item {
    pub row_id: String,
    pub group: String,
    pub position: i32,
    pub category: String,
    pub heading: String,
    /// Blocks.
    pub instructions: Value,
    /// Question cells.
    pub question: Value,
    pub choices: Vec<String>,
    pub reason: Option<String>,
    /// Context records.
    pub context: Option<Value>,
}

/// Why a file is not a review set.
#[derive(Debug, PartialEq, Eq, thiserror::Error)]
#[error("{field}: {problem}")]
pub struct FileError {
    /// Where, for example `items[2].choices[0]`. `file` is the whole file.
    pub field: String,
    pub problem: String,
}

/// The `format` of an audio set file (section 13.4).
const AUDIO_FORMAT: &str = "othertongue-review-audio-set";

/// A set file of one of the two kinds.
#[derive(Debug)]
pub enum SetFile {
    Text(ReviewSet),
    Audio(AudioSet),
}

/// An audio set file that passed every check (section 13.4).
#[derive(Debug)]
pub struct AudioSet {
    pub language: String,
    pub batch: String,
    /// `A<n>`.
    pub batch_number: String,
    pub reviewer: RoleId,
    pub source_path: String,
    pub source_sha256: String,
    pub source_commit: String,
    /// The approval bar of the score "correct sounds".
    pub bar_correct: i16,
    /// The approval bar of the score "natural".
    pub bar_natural: i16,
    pub clips: Vec<Clip>,
}

/// One row of an audio batch file.
#[derive(Debug)]
pub struct Clip {
    pub row_id: String,
    pub position: i32,
    /// The number of a group of alternatives, the same for each of its clips.
    pub group: Option<u32>,
    pub text: String,
    pub rendition_sha256: String,
    pub extension: String,
}

/// Read and check a set file of one of the two kinds, by its `format`.
pub fn parse_any(bytes: &[u8]) -> Result<SetFile, FileError> {
    let value = json(bytes)?;
    let node = Node {
        value: &value,
        path: String::new(),
    };
    if value.get("format").and_then(Value::as_str) == Some(AUDIO_FORMAT) {
        audio_set(&node).map(SetFile::Audio)
    } else {
        review_set(&node).map(SetFile::Text)
    }
}

/// Read and check a text set file.
pub fn parse(bytes: &[u8]) -> Result<ReviewSet, FileError> {
    let value = json(bytes)?;
    review_set(&Node {
        value: &value,
        path: String::new(),
    })
}

/// The JSON of a file that is not too large.
fn json(bytes: &[u8]) -> Result<Value, FileError> {
    let whole = |problem: String| FileError {
        field: "file".to_owned(),
        problem,
    };
    if bytes.len() > MAX_BYTES {
        return Err(whole("it has more than 4 MiB".to_owned()));
    }
    serde_json::from_slice(bytes).map_err(|err| whole(format!("it is not JSON: {err}")))
}

/// A value of the file and where it is.
struct Node<'a> {
    value: &'a Value,
    path: String,
}

impl<'a> Node<'a> {
    fn error(&self, problem: impl Into<String>) -> FileError {
        FileError {
            field: if self.path.is_empty() {
                "file".to_owned()
            } else {
                self.path.clone()
            },
            problem: problem.into(),
        }
    }

    fn child(&self, name: &str, value: &'a Value) -> Node<'a> {
        let path = if self.path.is_empty() {
            name.to_owned()
        } else {
            format!("{}.{name}", self.path)
        };
        Node { value, path }
    }

    /// An object with all of `required`, and no field outside `required` and
    /// `optional`.
    fn object(&self, required: &[&str], optional: &[&str]) -> Result<Object<'_, 'a>, FileError> {
        let map = self
            .value
            .as_object()
            .ok_or_else(|| self.error("it is not an object"))?;
        if let Some(name) = map
            .keys()
            .find(|name| !required.contains(&name.as_str()) && !optional.contains(&name.as_str()))
        {
            return Err(self.error(format!("unknown field {name:?}")));
        }
        if let Some(name) = required.iter().find(|name| !map.contains_key(**name)) {
            return Err(self.error(format!("the field {name:?} is missing")));
        }
        Ok(Object { node: self, map })
    }

    fn array(&self, min: usize, max: usize) -> Result<Vec<Node<'a>>, FileError> {
        let values = self
            .value
            .as_array()
            .ok_or_else(|| self.error("it is not an array"))?;
        if values.len() < min || values.len() > max {
            return Err(self.error(format!("it must have {min} to {max} entries")));
        }
        Ok(values
            .iter()
            .enumerate()
            .map(|(index, value)| Node {
                value,
                path: format!("{}[{index}]", self.path),
            })
            .collect())
    }

    fn string(&self) -> Result<&'a str, FileError> {
        self.value
            .as_str()
            .ok_or_else(|| self.error("it is not a string"))
    }

    /// A string that passes `valid`.
    fn matching(&self, valid: impl Fn(&str) -> bool) -> Result<String, FileError> {
        let text = self.string()?;
        if !valid(text) {
            return Err(self.error("it does not have the right form"));
        }
        Ok(text.to_owned())
    }

    fn one_of(&self, values: &[&str]) -> Result<&'a str, FileError> {
        let text = self.string()?;
        if !values.contains(&text) {
            return Err(self.error(format!("it must be one of {}", values.join(", "))));
        }
        Ok(text)
    }

    /// A text of `min` to `max` characters that section 7, rules 1 and 3 take
    /// without a change.
    fn text(&self, min: usize, max: usize) -> Result<String, FileError> {
        let text = self.string()?;
        let length = text.chars().count();
        if length < min || length > max {
            return Err(self.error(format!("it must have {min} to {max} characters")));
        }
        if let Some(c) = text.chars().find(|c| is_refused(*c)) {
            return Err(self.error(format!("it has the character U+{:04X}", u32::from(c))));
        }
        if !is_nfc(text) {
            return Err(self.error("it is not NFC text"));
        }
        if text.trim() != text {
            return Err(self.error("it has white space at an end"));
        }
        Ok(text.to_owned())
    }

    fn short_text(&self) -> Result<String, FileError> {
        self.text(1, SHORT_TEXT)
    }

    /// `None` for `null`.
    fn nullable(self) -> Option<Self> {
        (!self.value.is_null()).then_some(self)
    }
}

/// An object whose field names are checked.
struct Object<'n, 'a> {
    node: &'n Node<'a>,
    map: &'a Map<String, Value>,
}

impl<'a> Object<'_, 'a> {
    /// A field that [`Node::object`] requires.
    fn get(&self, name: &str) -> Node<'a> {
        self.node
            .child(name, self.map.get(name).unwrap_or(&Value::Null))
    }

    fn optional(&self, name: &str) -> Option<Node<'a>> {
        self.map.get(name).map(|value| self.node.child(name, value))
    }
}

fn review_set(node: &Node<'_>) -> Result<ReviewSet, FileError> {
    let set = node.object(
        &[
            "format",
            "version",
            "language",
            "batch",
            "batch_number",
            "reviewer",
            "source",
            "title",
            "intro",
            "items",
        ],
        &[],
    )?;
    set.get("format").one_of(&["othertongue-review-set"])?;
    let version = set.get("version");
    if version.value.as_u64() != Some(1) {
        return Err(version.error("it must be 1"));
    }
    let source_node = set.get("source");
    let source = source_node.object(&["path", "sha256", "commit"], &[])?;
    let reviewer = set.get("reviewer");
    let batch_number = set.get("batch_number").matching(is_batch_number)?;
    let items_node = set.get("items");
    let items: Vec<Item> = items_node
        .array(1, 500)?
        .iter()
        .map(|node| item(node, &batch_number))
        .collect::<Result<_, _>>()?;

    // Section 3.6, rule 1: positions 1 to n and unique row IDs.
    let mut positions = HashSet::new();
    let mut row_ids = HashSet::new();
    for (index, item) in items.iter().enumerate() {
        let error = |field: &str, problem: &str| FileError {
            field: format!("items[{index}].{field}"),
            problem: problem.to_owned(),
        };
        if !usize::try_from(item.position).is_ok_and(|position| position <= items.len())
            || !positions.insert(item.position)
        {
            return Err(error("position", "the positions must be 1 to n, each once"));
        }
        if !row_ids.insert(item.row_id.as_str()) {
            return Err(error("row_id", "another item has this row ID"));
        }
    }

    Ok(ReviewSet {
        language: set.get("language").matching(is_language)?,
        batch: set.get("batch").matching(is_batch)?,
        batch_number,
        reviewer: RoleId::parse(reviewer.string()?)
            .ok_or_else(|| reviewer.error("it is not a role ID"))?,
        source_path: source.get("path").matching(is_source_path)?,
        source_sha256: source.get("sha256").matching(|text| is_hex(text, 64))?,
        source_commit: source
            .get("commit")
            .matching(|text| is_hex(text, 40) || is_hex(text, 64))?,
        title: set.get("title").short_text()?,
        intro: blocks(&set.get("intro"))?,
        items,
    })
}

fn audio_set(node: &Node<'_>) -> Result<AudioSet, FileError> {
    let set = node.object(
        &[
            "format",
            "version",
            "language",
            "batch",
            "batch_number",
            "reviewer",
            "source",
            "bars",
            "clips",
        ],
        &[],
    )?;
    set.get("format").one_of(&[AUDIO_FORMAT])?;
    let version = set.get("version");
    if version.value.as_u64() != Some(1) {
        return Err(version.error("it must be 1"));
    }
    let source_node = set.get("source");
    let source = source_node.object(&["path", "sha256", "commit"], &[])?;
    let bars_node = set.get("bars");
    let bars = bars_node.object(&["correct_sounds", "natural"], &[])?;
    let bar = |name| {
        let node = bars.get(name);
        node.value
            .as_i64()
            .and_then(|bar| i16::try_from(bar).ok())
            .filter(|bar| (1..=5).contains(bar))
            .ok_or_else(|| node.error("it must be a number from 1 to 5"))
    };
    let reviewer = set.get("reviewer");
    let batch_number = set
        .get("batch_number")
        .matching(|text| text.strip_prefix('A').is_some_and(is_batch_number))?;
    let clips: Vec<Clip> = set
        .get("clips")
        .array(1, 999)?
        .iter()
        .map(|node| clip(node, &batch_number))
        .collect::<Result<_, _>>()?;
    check_clips(&clips)?;

    Ok(AudioSet {
        language: set.get("language").matching(is_language)?,
        batch: set.get("batch").matching(is_batch)?,
        reviewer: RoleId::parse(reviewer.string()?)
            .ok_or_else(|| reviewer.error("it is not a role ID"))?,
        source_path: source.get("path").matching(is_source_path)?,
        source_sha256: source.get("sha256").matching(|text| is_hex(text, 64))?,
        source_commit: source
            .get("commit")
            .matching(|text| is_hex(text, 40) || is_hex(text, 64))?,
        bar_correct: bar("correct_sounds")?,
        bar_natural: bar("natural")?,
        batch_number,
        clips,
    })
}

fn clip(node: &Node<'_>, batch_number: &str) -> Result<Clip, FileError> {
    let clip = node.object(
        &[
            "row_id",
            "position",
            "group",
            "text",
            "rendition_sha256",
            "extension",
        ],
        &[],
    )?;
    let row_node = clip.get("row_id");
    let row_id = row_node.string()?;
    let in_batch = row_id
        .strip_prefix(batch_number)
        .and_then(|rest| rest.strip_prefix('-'))
        .is_some_and(|number| number.len() == 3 && number.bytes().all(|b| b.is_ascii_digit()));
    if !in_batch {
        return Err(row_node.error("it is not a row ID of this batch"));
    }
    let number = |node: &Node<'_>| {
        node.value
            .as_u64()
            .and_then(|number| u32::try_from(number).ok())
            .filter(|number| (1..=999).contains(number))
            .ok_or_else(|| node.error("it must be a number from 1 to 999"))
    };
    let position_node = clip.get("position");
    let position = i32::try_from(number(&position_node)?)
        .map_err(|_| position_node.error("it must be a number from 1 to 999"))?;
    let group = clip.get("group").nullable().map(|node| number(&node));
    Ok(Clip {
        row_id: row_id.to_owned(),
        position,
        group: group.transpose()?,
        text: clip.get("text").short_text()?,
        rendition_sha256: clip
            .get("rendition_sha256")
            .matching(|text| is_hex(text, 64))?,
        extension: clip.get("extension").one_of(&["webm"])?.to_owned(),
    })
}

/// The rules across the clips of a set: positions 1 to n, unique row IDs, a
/// group of two or more clips at positions next to each other, and one
/// rendition at most twice (a repeat pair). The clips of a group have one text,
/// and so have the clips of a pair. A pair is `min(15, floor(n / 2))` or more
/// positions apart.
fn check_clips(clips: &[Clip]) -> Result<(), FileError> {
    let error = |index: usize, field: &str, problem: &str| FileError {
        field: format!("clips[{index}].{field}"),
        problem: problem.to_owned(),
    };
    let mut positions = HashSet::new();
    let mut row_ids = HashSet::new();
    let mut renditions: HashMap<&str, usize> = HashMap::new();
    let mut groups: HashMap<u32, Vec<i32>> = HashMap::new();
    for (index, clip) in clips.iter().enumerate() {
        if !usize::try_from(clip.position).is_ok_and(|position| position <= clips.len())
            || !positions.insert(clip.position)
        {
            return Err(error(
                index,
                "position",
                "the positions must be 1 to n, each once",
            ));
        }
        if !row_ids.insert(clip.row_id.as_str()) {
            return Err(error(index, "row_id", "another clip has this row ID"));
        }
        let uses = renditions.entry(&clip.rendition_sha256).or_default();
        *uses += 1;
        if *uses > 2 {
            return Err(error(
                index,
                "rendition_sha256",
                "a clip is in a set at most twice",
            ));
        }
        if let Some(group) = clip.group {
            groups.entry(group).or_default().push(clip.position);
        }
    }
    for (index, clip) in clips.iter().enumerate() {
        let Some(places) = clip.group.and_then(|group| groups.get(&group)) else {
            continue;
        };
        let (Some(first), Some(last)) = (places.iter().min(), places.iter().max()) else {
            continue;
        };
        if places.len() < 2 || usize::try_from(last - first + 1).ok() != Some(places.len()) {
            return Err(error(
                index,
                "group",
                "a group has two or more clips at positions next to each other",
            ));
        }
    }
    let gap = (clips.len() / 2).min(REPEAT_MIN_GAP);
    let mut group_texts: HashMap<u32, String> = HashMap::new();
    let mut first_clips: HashMap<&str, &Clip> = HashMap::new();
    for (index, clip) in clips.iter().enumerate() {
        let text = text_of_group(&clip.text);
        if let Some(group) = clip.group
            && *group_texts.entry(group).or_insert_with(|| text.clone()) != text
        {
            return Err(error(index, "text", "the clips of a group have one text"));
        }
        let Some(first) = first_clips.insert(&clip.rendition_sha256, clip) else {
            continue;
        };
        if text_of_group(&first.text) != text {
            return Err(error(index, "text", "a repeat pair has one text"));
        }
        if usize::try_from(first.position.abs_diff(clip.position)).is_ok_and(|apart| apart < gap) {
            return Err(error(
                index,
                "position",
                "the two clips of a repeat pair are too near each other",
            ));
        }
    }
    Ok(())
}

/// The text as a text group compares it: with no ZWNJ and no ZWJ (ADR-0009
/// section 7, audio holders).
fn text_of_group(text: &str) -> String {
    text.replace(['\u{200c}', '\u{200d}'], "")
}

fn item(node: &Node<'_>, batch_number: &str) -> Result<Item, FileError> {
    let item = node.object(
        &[
            "row_id",
            "group",
            "position",
            "category",
            "heading",
            "instructions",
            "question",
            "choices",
            "reason",
            "context",
        ],
        &[],
    )?;

    let row_node = item.get("row_id");
    let row_id = row_node.string()?;
    let (group, row_batch) =
        split_row_id(row_id).ok_or_else(|| row_node.error("it is not a row ID"))?;
    // Section 3.6, rule 2.
    match row_batch {
        Some(number) if number != batch_number => {
            return Err(row_node.error("its batch number is not batch_number"));
        }
        None if !matches!(batch_number, "1" | "2") => {
            return Err(row_node.error("only batches 1 and 2 have short row IDs"));
        }
        _ => {}
    }
    let group_node = item.get("group");
    if group_node.string()? != group {
        return Err(group_node.error("it must be the row ID without its letter"));
    }

    let position_node = item.get("position");
    let position = position_node
        .value
        .as_i64()
        .and_then(|position| i32::try_from(position).ok())
        .filter(|position| (1..=500).contains(position))
        .ok_or_else(|| position_node.error("it must be a number from 1 to 500"))?;

    let category = item.get("category").one_of(&CATEGORIES)?;

    let question_node = item.get("question");
    for cell in question_node.array(1, 12)? {
        let cell = cell.object(&["header", "text"], &[])?;
        cell.get("header").short_text()?;
        cell.get("text").text(1, TEXT)?;
    }

    let choices_node = item.get("choices");
    let choices = choices(&choices_node)?;
    if FREE_CATEGORIES.contains(&category) {
        if !choices.is_empty() {
            return Err(choices_node.error("a row of this category has no choices"));
        }
    } else if choices.len() < 2 {
        return Err(choices_node.error("a row of this category has two or more choices"));
    }

    let reason = item.get("reason").nullable();
    let context_node = item.get("context").nullable();
    if let Some(node) = &context_node {
        for record in node.array(1, 5)? {
            context_record(&record)?;
        }
    }
    let instructions = blocks(&item.get("instructions"))?;

    Ok(Item {
        row_id: row_id.to_owned(),
        group: group.to_owned(),
        position,
        category: category.to_owned(),
        heading: item.get("heading").text(0, SHORT_TEXT)?,
        instructions,
        question: question_node.value.clone(),
        choices,
        reason: reason.map(|node| node.text(1, TEXT)).transpose()?,
        context: context_node.map(|node| node.value.clone()),
    })
}

fn choices(node: &Node<'_>) -> Result<Vec<String>, FileError> {
    let mut seen = HashSet::new();
    node.array(0, 12)?
        .iter()
        .map(|node| {
            let choice = node.text(1, SHORT_TEXT)?;
            let lower = choice.to_lowercase();
            if lower.starts_with("other:") || lower.starts_with("no:") {
                return Err(node.error("a choice does not start with \"other:\" or \"no:\""));
            }
            if choice.contains(['|', '*', '`', '[']) {
                return Err(node.error("a choice has no \"|\" and no Markdown mark"));
            }
            // Section 3.6, rule 3.
            if !is_valid_answer(&choice) {
                return Err(node.error("it is not a valid answer"));
            }
            if !seen.insert(compare_form(&choice)) {
                return Err(node.error("another choice of this row is the same"));
            }
            Ok(choice)
        })
        .collect()
}

/// Check a list of blocks and give its value.
fn blocks(node: &Node<'_>) -> Result<Value, FileError> {
    for block in node.array(0, 100)? {
        let object = block.object(&["kind", "text"], &["level"])?;
        let heading = object.get("kind").one_of(&["h", "p", "li"])? == "h";
        object.get("text").text(1, TEXT)?;
        match object.optional("level") {
            Some(level) if heading => {
                if !level
                    .value
                    .as_u64()
                    .is_some_and(|level| (2..=6).contains(&level))
                {
                    return Err(level.error("it must be a number from 2 to 6"));
                }
            }
            Some(level) => return Err(level.error("only a heading has a level")),
            None if heading => return Err(block.error("a heading needs a level")),
            None => {}
        }
    }
    Ok(node.value.clone())
}

fn context_record(node: &Node<'_>) -> Result<(), FileError> {
    let record = node.object(
        &[
            "type",
            "script",
            "romanizations",
            "meanings_en",
            "register",
            "example",
        ],
        &[],
    )?;
    let is_example = record.get("type").one_of(&["lexeme", "example"])? == "example";
    record.get("script").short_text()?;
    for romanization in record.get("romanizations").array(0, 50)? {
        romanization.short_text()?;
    }
    let meanings = if is_example { 1 } else { 10 };
    for meaning in record.get("meanings_en").array(1, meanings)? {
        meaning.short_text()?;
    }
    record.get("register").one_of(&REGISTERS)?;
    if let Some(example) = record.get("example").nullable() {
        if is_example {
            return Err(example.error("an example record has null here"));
        }
        let example = example.object(&["script", "translation_en"], &[])?;
        example.get("script").short_text()?;
        example.get("translation_en").short_text()?;
    }
    Ok(())
}

fn is_language(text: &str) -> bool {
    (2..=3).contains(&text.len()) && text.bytes().all(|b| b.is_ascii_lowercase())
}

/// A batch file name without `.md`: a date, `-` and a name.
fn is_batch(text: &str) -> bool {
    let bytes = text.as_bytes();
    text.len() <= 100
        && bytes.len() > 11
        && bytes[..11].iter().enumerate().all(|(index, b)| {
            if matches!(index, 4 | 7 | 10) {
                *b == b'-'
            } else {
                b.is_ascii_digit()
            }
        })
        && bytes[11].is_ascii_alphanumeric()
        && bytes[11..]
            .iter()
            .all(|b| b.is_ascii_alphanumeric() || *b == b'-')
}

fn is_source_path(text: &str) -> bool {
    text.len() <= 140
        && text
            .strip_prefix("content/review/")
            .and_then(|name| name.strip_suffix(".md"))
            .is_some_and(is_batch)
}

fn is_batch_number(text: &str) -> bool {
    (1..=6).contains(&text.len())
        && !text.starts_with('0')
        && text.bytes().all(|b| b.is_ascii_digit())
}

fn is_hex(text: &str, length: usize) -> bool {
    text.len() == length && text.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// The group of a row ID and, for a `B<n>-` ID, its batch number `n`. `None`
/// when the text is not a row ID.
fn split_row_id(row_id: &str) -> Option<(&str, Option<&str>)> {
    let group = row_id
        .strip_suffix(|c: char| c.is_ascii_lowercase())
        .unwrap_or(row_id);
    let digits = |text: &str, min: usize, max: usize| {
        (min..=max).contains(&text.len()) && text.bytes().all(|b| b.is_ascii_digit())
    };
    if let Some((batch, number)) = group.split_once('-') {
        let batch = batch.strip_prefix('B')?;
        (is_batch_number(batch) && digits(number, 2, 3)).then_some((group, Some(batch)))
    } else {
        let number = group.strip_prefix(|c: char| c.is_ascii_uppercase())?;
        digits(number, 1, 2).then_some((group, None))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const EXAMPLE: &str =
        include_str!("../../../../content/fixtures/review-portal/review-set.example.json");

    fn example() -> Value {
        serde_json::from_str(EXAMPLE).unwrap()
    }

    fn check(value: &Value) -> Result<ReviewSet, FileError> {
        parse(value.to_string().as_bytes())
    }

    /// The field of the error after `pointer` of the example got `value`.
    fn refused(pointer: &str, value: Value) -> String {
        let mut set = example();
        *set.pointer_mut(pointer).unwrap() = value;
        check(&set).unwrap_err().field
    }

    #[test]
    fn the_example_is_a_set() {
        let set = parse(EXAMPLE.as_bytes()).unwrap();
        assert_eq!(set.batch_number, "900");
        assert_eq!(set.reviewer.as_str(), "ns-1");
        assert_eq!(
            set.items.len(),
            example()["items"].as_array().unwrap().len()
        );
        assert_eq!(set.items[0].group, "B900-01");
    }

    /// A list of `count` clips in order, with the clips at `first` and
    /// `second` as a repeat pair.
    fn pair(count: i32, first: i32, second: i32) -> Result<(), String> {
        let clips: Vec<Clip> = (1..=count)
            .map(|position| Clip {
                row_id: format!("A1-{position:03}"),
                position,
                group: None,
                text: "a".to_owned(),
                rendition_sha256: if position == second {
                    first.to_string()
                } else {
                    position.to_string()
                },
                extension: "webm".to_owned(),
            })
            .collect();
        check_clips(&clips).map_err(|error| error.field)
    }

    #[test]
    fn a_repeat_pair_is_apart_by_half_of_the_set_and_at_most_15() {
        assert_eq!(pair(7, 1, 4), Ok(()));
        assert_eq!(pair(7, 1, 3), Err("clips[2].position".to_owned()));
        assert_eq!(pair(40, 1, 16), Ok(()));
        assert_eq!(pair(40, 1, 15), Err("clips[14].position".to_owned()));
    }

    #[test]
    fn a_text_of_a_group_does_not_count_the_joiners() {
        assert_eq!(text_of_group("a\u{200c}b\u{200d}"), "ab");
    }

    // Section 3.6: the checks that the schema does not have.
    #[test]
    fn positions_are_1_to_n() {
        let count = example()["items"].as_array().unwrap().len();
        assert_eq!(
            refused("/items/1/position", json!(1)),
            "items[1].position",
            "twice"
        );
        assert_eq!(
            refused("/items/0/position", json!(count + 1)),
            "items[0].position",
            "a gap"
        );
    }

    #[test]
    fn row_ids_are_unique_and_give_their_group() {
        assert_eq!(
            refused("/items/1/row_id", json!("B900-01a")),
            "items[1].row_id"
        );
        assert_eq!(
            refused("/items/0/group", json!("B900-02")),
            "items[0].group"
        );
    }

    #[test]
    fn a_row_id_belongs_to_the_batch() {
        assert_eq!(
            refused("/items/0/row_id", json!("B901-01a")),
            "items[0].row_id"
        );
        // A short ID in batch 900.
        assert_eq!(refused("/items/0/row_id", json!("A1")), "items[0].row_id");
    }

    #[test]
    fn batches_1_and_2_have_short_row_ids() {
        for (number, allowed) in [("1", true), ("2", true), ("3", false)] {
            let mut set = example();
            set["batch_number"] = json!(number);
            let mut item = set["items"][0].clone();
            item["row_id"] = json!("M9b");
            item["group"] = json!("M9");
            set["items"] = json!([item]);
            assert_eq!(check(&set).is_ok(), allowed, "batch {number}");
        }
    }

    #[test]
    fn choices_are_unique_valid_answers() {
        assert_eq!(
            refused("/items/0/choices", json!(["yes", "Yes"])),
            "items[0].choices[1]"
        );
        for bad in ["Not sure.", "?", "-", "skipped"] {
            assert_eq!(
                refused("/items/0/choices/1", json!(bad)),
                "items[0].choices[1]",
                "{bad}"
            );
        }
    }

    #[test]
    fn a_text_is_nfc_and_trimmed() {
        // U+0C46 U+0C56 is the NFD form of U+0C48.
        assert_eq!(refused("/title", json!("\u{c15}\u{c46}\u{c56}")), "title");
        assert_eq!(refused("/title", json!("title ")), "title");
        assert_eq!(
            refused("/items/0/context/0/script", json!(" a")),
            "items[0].context[0].script"
        );
    }

    #[test]
    fn a_file_that_is_not_a_set_is_refused() {
        for bytes in [&b""[..], b"{", b"\xff", b"[]", b"null", b"\xef\xbb\xbf{}"] {
            assert_eq!(parse(bytes).unwrap_err().field, "file", "{bytes:?}");
        }
        let mut big = EXAMPLE.as_bytes().to_vec();
        big.resize(MAX_BYTES + 1, b' ');
        assert_eq!(
            parse(&big).unwrap_err().problem,
            "it has more than 4 MiB".to_owned()
        );
        big.truncate(MAX_BYTES);
        assert!(parse(&big).is_ok());
    }
}
